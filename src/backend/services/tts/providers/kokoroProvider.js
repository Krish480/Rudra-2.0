/**
 * Local Kokoro TTS Provider Adapter
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Kokoro provider must only be accessed on the server side.");
}

import { createRequire } from "node:module";
import { logger } from "@backend/utils/logger";
import { TTSError } from "@backend/services/tts/ttsError";
import { pcmToWav } from "@backend/services/tts/wav";

const DEFAULT_KOKORO_VOICE = "am_adam";
const KOKORO_MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

function getKokoroState() {
  if (!globalThis.__rudraKokoroState) {
    globalThis.__rudraKokoroState = {
      instance: null,
      initPromise: null,
      inferenceQueue: Promise.resolve(),
    };
  }
  return globalThis.__rudraKokoroState;
}

/**
 * Checks synchronous package availability and cached initialization status without downloading the model.
 */
export function getKokoroHealth() {
  const state = getKokoroState();
  try {
    const req = createRequire(import.meta.url);
    req.resolve("kokoro-js");
    return {
      configured: true,
      status: "ok",
      initialized: Boolean(state.instance),
      detail: state.instance
        ? "Kokoro-82M v1.0 ONNX pipeline loaded in memory"
        : "kokoro-js installed (downloads ~82MB ONNX model on first synthesis)",
    };
  } catch (err) {
    return {
      configured: false,
      status: "missing_dependency",
      initialized: false,
      detail: `kokoro-js package unavailable: ${err.message}`,
    };
  }
}

function isModuleNotFoundError(err) {
  const msg = String(err?.message || "").toLowerCase();
  return (
    err?.code === "ERR_MODULE_NOT_FOUND" ||
    err?.code === "MODULE_NOT_FOUND" ||
    msg.includes("cannot find package") ||
    msg.includes("cannot find module")
  );
}

/**
 * Lazy, globalThis-cached singleton initialization of the local Kokoro TTS model.
 */
async function getOrInitKokoroInstance() {
  const state = getKokoroState();
  if (state.instance) return state.instance;
  if (state.initPromise) return await state.initPromise;

  state.initPromise = (async () => {
    const initStartTime = Date.now();
    logger.info("Initializing local Kokoro TTS model session...", { modelId: KOKORO_MODEL_ID });

    let kokoroModule;
    try {
      kokoroModule = await import("kokoro-js");
    } catch (importErr) {
      state.initPromise = null;
      const code = isModuleNotFoundError(importErr) ? "KOKORO_NOT_INSTALLED" : "KOKORO_INIT_FAILED";
      throw new TTSError({
        provider: "kokoro",
        code,
        status: 503,
        retryable: false,
        fallbackEligible: false,
        cause: importErr,
        message:
          code === "KOKORO_NOT_INSTALLED"
            ? 'Local Kokoro TTS dependency ("kokoro-js") is not installed.'
            : `Failed to load Kokoro TTS runtime: ${importErr.message}`,
      });
    }

    try {
      const KokoroTTS =
        kokoroModule.KokoroTTS || kokoroModule.default?.KokoroTTS || kokoroModule.default;

      if (!KokoroTTS) {
        throw new Error("KokoroTTS class not found in kokoro-js package exports.");
      }

      let instance;
      if (typeof KokoroTTS.from_pretrained === "function") {
        instance = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, { dtype: "q8" });
      } else if (typeof KokoroTTS === "function") {
        instance = new KokoroTTS({ dtype: "q8" });
        if (typeof instance.init === "function") {
          await instance.init();
        }
      } else {
        throw new Error("KokoroTTS does not expose a supported initialization method.");
      }

      state.instance = instance;
      logger.info("Kokoro TTS model initialized successfully", {
        initDurationMs: Date.now() - initStartTime,
      });
      return state.instance;
    } catch (err) {
      state.initPromise = null;
      if (err instanceof TTSError) throw err;

      const rawMsg = err?.message || "Unknown Kokoro initialization failure";
      logger.error("Kokoro TTS initialization failed", { error: rawMsg });

      const friendlyHint = /fetch|network|enotfound|etimedout|econn/i.test(rawMsg)
        ? `Kokoro ONNX model download failed (${rawMsg}). Check network access to huggingface.co on first run.`
        : `Kokoro local voice initialization failed: ${rawMsg}`;

      throw new TTSError({
        provider: "kokoro",
        code: "KOKORO_INIT_FAILED",
        status: 503,
        retryable: true,
        fallbackEligible: false,
        cause: err,
        message: friendlyHint,
      });
    }
  })();

  return await state.initPromise;
}

function toArrayBuffer(bytesOrBuffer) {
  if (bytesOrBuffer instanceof ArrayBuffer) {
    return bytesOrBuffer;
  }
  if (ArrayBuffer.isView(bytesOrBuffer)) {
    return bytesOrBuffer.buffer.slice(
      bytesOrBuffer.byteOffset,
      bytesOrBuffer.byteOffset + bytesOrBuffer.byteLength
    );
  }
  throw new Error("Unsupported WAV buffer output from Kokoro.");
}

/**
 * Generates WAV speech audio using local Kokoro ONNX.
 * Serializes inference requests via a globalThis async queue.
 */
export async function generateKokoroSpeech({ text, voiceId }) {
  const instance = await getOrInitKokoroInstance();
  const state = getKokoroState();
  const selectedVoice = voiceId || DEFAULT_KOKORO_VOICE;

  return new Promise((resolve, reject) => {
    state.inferenceQueue = state.inferenceQueue
      .catch(() => {})
      .then(async () => {
        const inferenceStartTime = Date.now();
        try {
          logger.info("Starting Kokoro TTS inference", {
            textLength: text.length,
            voice: selectedVoice,
          });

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

          if (!audioResult) {
            throw new Error("Kokoro returned an empty audio result.");
          }

          const sampleRate = audioResult.sampling_rate || audioResult.sampleRate || 24000;
          let arrayBuffer;

          if (typeof audioResult.toWav === "function") {
            const wavData = audioResult.toWav();
            arrayBuffer = toArrayBuffer(wavData);
          } else {
            let rawPcm = audioResult.audio || audioResult.samples || audioResult.data || audioResult;
            if (rawPcm?.data instanceof Float32Array) {
              rawPcm = rawPcm.data;
            }
            if (!rawPcm || typeof rawPcm.length !== "number" || rawPcm.length === 0) {
              throw new Error("Kokoro returned empty or unrecognized PCM audio samples.");
            }
            const wavBuffer = pcmToWav(rawPcm, sampleRate, 1);
            arrayBuffer = toArrayBuffer(wavBuffer);
          }

          logger.info("Kokoro TTS inference completed", {
            inferenceDurationMs: Date.now() - inferenceStartTime,
            sampleRate,
            wavByteLength: arrayBuffer.byteLength,
          });

          resolve({
            audioBuffer: arrayBuffer,
            contentType: "audio/wav",
            provider: "kokoro",
            sampleRate,
          });
        } catch (err) {
          if (err instanceof TTSError) {
            reject(err);
            return;
          }
          logger.error("Kokoro TTS synthesis error", {
            error: err.message || err.code,
            voice: selectedVoice,
          });
          reject(
            new TTSError({
              provider: "kokoro",
              code: "KOKORO_SYNTHESIS_FAILED",
              status: 503,
              retryable: true,
              fallbackEligible: false,
              cause: err,
              message: `Kokoro speech synthesis failed: ${err.message}`,
            })
          );
        }
      });
  });
}
