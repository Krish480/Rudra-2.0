/**
 * Local Kokoro TTS Provider Adapter
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
    throw new Error("[Config Error] Kokoro provider must only be accessed on the server side.");
}

import { logger } from "@backend/utils/logger";
import { TTSError } from "@backend/services/tts/ttsError";
import { pcmToWav } from "@backend/services/tts/wav";

let ttsInstance = null;
let initPromise = null;
let inferenceQueue = Promise.resolve();

const DEFAULT_KOKORO_VOICE = "am_adam";

/**
 * Lazy, singleton initialization of the local Kokoro TTS model.
 * Uses promise caching to prevent concurrent model initializations.
 */
async function getOrInitKokoroInstance() {
    if (ttsInstance) return ttsInstance;

    if (initPromise) {
        return await initPromise;
    }

    initPromise = (async () => {
        const initStartTime = Date.now();
        try {
            logger.info("Initializing local Kokoro TTS model session...");

            // Runtime dynamic import avoids build-time bundling failure when optional kokoro-js is not installed
            let kokoroModule;
            try {
                kokoroModule = await Function('return import("kokoro-js")')();
            } catch (importErr) {
                throw new Error(`Optional fallback dependency "kokoro-js" is not installed or failed to load: ${importErr.message}`);
            }
            const KokoroTTS = kokoroModule.KokoroTTS || kokoroModule.default?.KokoroTTS || kokoroModule.default;

            if (!KokoroTTS) {
                throw new Error("KokoroTTS class not found in kokoro-js package exports.");
            }

            let instance;
            if (typeof KokoroTTS.from_pretrained === "function") {
                instance = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-ONNX", {
                    dtype: "q8"
                });
            } else if (typeof KokoroTTS === "function") {
                instance = new KokoroTTS({ dtype: "q8" });
                if (typeof instance.init === "function") {
                    await instance.init();
                }
            } else {
                throw new Error("KokoroTTS class does not expose a supported instantiation method.");
            }

            ttsInstance = instance;
            const initDurationMs = Date.now() - initStartTime;
            logger.info("Kokoro TTS model initialized successfully", { initDurationMs });
            return ttsInstance;

        } catch (err) {
            initPromise = null; // Clear cached promise on failure to allow subsequent retries
            logger.error("Kokoro TTS initialization failed", { error: err.message || err.code });
            throw new TTSError({
                provider: "kokoro",
                code: "kokoro_init_failed",
                status: null,
                retryable: true,
                fallbackEligible: false,
                cause: err,
                message: `Failed to initialize local Kokoro TTS model: ${err.message}`
            });
        }
    })();

    return await initPromise;
}

/**
 * Generates speech using local Kokoro ONNX model.
 * Serializes inference requests via an async queue to avoid CPU thread contention.
 * 
 * @param {Object} options
 * @param {string} options.text - Text to convert to speech
 * @param {string} [options.voiceId] - Optional voice ID (defaults to "am_adam")
 * @returns {Promise<{ audioBuffer: ArrayBuffer, contentType: string, provider: string, sampleRate: number }>}
 */
export async function generateKokoroSpeech({ text, voiceId }) {
    const instance = await getOrInitKokoroInstance();
    const selectedVoice = voiceId || DEFAULT_KOKORO_VOICE;

    const resultPromise = new Promise((resolve, reject) => {
        inferenceQueue = inferenceQueue.then(async () => {
            const inferenceStartTime = Date.now();
            try {
                logger.info("Starting Kokoro TTS inference", { textLength: text.length, voice: selectedVoice });

                let audioResult;
                if (typeof instance.generate === "function") {
                    audioResult = await instance.generate(text, { voice: selectedVoice, speed: 1.0 });
                } else if (typeof instance.speak === "function") {
                    audioResult = await instance.speak(text, { voice: selectedVoice });
                } else if (typeof instance === "function") {
                    audioResult = await instance(text, { voice: selectedVoice });
                } else {
                    throw new Error("Unsupported Kokoro instance generation method.");
                }

                // Extract PCM samples and sample rate
                let rawPcm = audioResult.audio || audioResult.samples || audioResult.data || audioResult;
                let sampleRate = audioResult.sampling_rate || audioResult.sampleRate || 24000;

                if (rawPcm && rawPcm.data && rawPcm.data instanceof Float32Array) {
                    rawPcm = rawPcm.data;
                }

                if (!rawPcm || typeof rawPcm.length !== "number") {
                    throw new Error("Kokoro returned empty or unrecognized audio PCM data.");
                }

                // Convert PCM float/int array into standard 44-byte WAV Buffer
                const wavBuffer = pcmToWav(rawPcm, sampleRate, 1);
                const inferenceDurationMs = Date.now() - inferenceStartTime;

                logger.info("Kokoro TTS inference completed", {
                    inferenceDurationMs,
                    sampleRate,
                    pcmLength: rawPcm.length,
                    wavByteLength: wavBuffer.byteLength
                });

                const arrayBuffer = wavBuffer.buffer.slice(
                    wavBuffer.byteOffset,
                    wavBuffer.byteOffset + wavBuffer.byteLength
                );

                resolve({
                    audioBuffer: arrayBuffer,
                    contentType: "audio/wav",
                    provider: "kokoro",
                    sampleRate
                });

            } catch (err) {
                logger.error("Kokoro TTS inference error", { error: err.message || err.code, voice: selectedVoice });
                reject(new TTSError({
                    provider: "kokoro",
                    code: "kokoro_inference_failed",
                    status: null,
                    retryable: true,
                    fallbackEligible: false,
                    cause: err,
                    message: `Kokoro speech generation failed: ${err.message}`
                }));
            }
        });
    });

    return await resultPromise;
}
