/**
 * Server-Side TTS Provider Abstraction & Fallback Orchestrator
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] TTS Provider must only be accessed on the server side.");
}

import { generateElevenLabsSpeech } from "@backend/services/tts/providers/elevenLabsProvider";
import { generateKokoroSpeech } from "@backend/services/tts/providers/kokoroProvider";
import { TTSError } from "@backend/services/tts/ttsError";
import { validateTtsProvider, validateTtsVoice } from "@backend/config/allowlists";
import { logger } from "@backend/utils/logger";

export { TTSError };

function buildFallbackMetadata(primaryError) {
  if (primaryError.code === "quota_exceeded" || primaryError.code === "insufficient_credits") {
    return {
      fallbackCode: "ELEVENLABS_QUOTA_EXCEEDED",
      fallbackNotice: "ElevenLabs token limit reached — switched to Kokoro voice.",
    };
  }
  if (primaryError.code === "rate_limit") {
    return {
      fallbackCode: "ELEVENLABS_RATE_LIMITED",
      fallbackNotice: "ElevenLabs rate limit reached — switched to Kokoro voice.",
    };
  }
  return {
    fallbackCode: "ELEVENLABS_FALLBACK",
    fallbackNotice: "ElevenLabs unavailable — switched to Kokoro voice.",
  };
}

/**
 * Primary entry point for speech generation across supported providers.
 * Executes ElevenLabs primary, falling back to local Kokoro on eligible failure.
 */
export async function generateSpeech({ text, voiceId, provider, adapters = {} }) {
  if (!text || typeof text !== "string" || text.trim().length === 0) {
    throw new TTSError({
      provider: provider || "unknown",
      code: "invalid_input",
      status: 400,
      retryable: false,
      fallbackEligible: false,
      message: "Valid text is required for voice generation.",
    });
  }

  const providerCheck = validateTtsProvider(provider);
  if (!providerCheck.valid) {
    throw new TTSError({
      provider: String(provider),
      code: "invalid_provider",
      status: 400,
      retryable: false,
      fallbackEligible: false,
      message: "Unsupported TTS provider selected.",
    });
  }

  const voiceCheck = validateTtsVoice(voiceId);
  if (!voiceCheck.valid) {
    throw new TTSError({
      provider: providerCheck.provider,
      code: "invalid_voice",
      status: 400,
      retryable: false,
      fallbackEligible: false,
      message: "Unsupported voice ID selected.",
    });
  }

  const elevenLabsFn = adapters.elevenLabs || generateElevenLabsSpeech;
  const kokoroFn = adapters.kokoro || generateKokoroSpeech;

  const elevenLabsVoice = voiceCheck.voiceProvider === "elevenlabs" ? voiceCheck.voiceId : undefined;
  const kokoroVoice = voiceCheck.voiceProvider === "kokoro" ? voiceCheck.voiceId : undefined;

  if (providerCheck.provider === "kokoro") {
    return await kokoroFn({ text, voiceId: kokoroVoice });
  }

  if (providerCheck.provider === "elevenlabs") {
    return await elevenLabsFn({ text, voiceId: elevenLabsVoice });
  }

  // Automatic Fallback Strategy ("auto"): ElevenLabs Primary -> Kokoro Secondary
  try {
    return await elevenLabsFn({ text, voiceId: elevenLabsVoice });
  } catch (primaryError) {
    const isFallbackEligible = primaryError instanceof TTSError && primaryError.fallbackEligible;

    if (isFallbackEligible) {
      logger.warn("Primary ElevenLabs TTS failed; triggering local Kokoro TTS fallback", {
        primaryCode: primaryError.code,
        primaryStatus: primaryError.status,
        primaryError: primaryError.message,
      });

      try {
        const kokoroResult = await kokoroFn({ text, voiceId: kokoroVoice });
        const fallbackMeta = buildFallbackMetadata(primaryError);

        logger.info("Local Kokoro TTS fallback successfully generated speech", {
          textLength: text.length,
          contentType: kokoroResult.contentType,
        });

        return {
          ...kokoroResult,
          ...fallbackMeta,
        };
      } catch (fallbackError) {
        logger.error("Local Kokoro TTS fallback also failed", {
          fallbackCode: fallbackError.code,
          fallbackError: fallbackError.message,
        });

        const failedErr = new TTSError({
          provider: "kokoro",
          code: "all_providers_failed",
          status: 502,
          retryable: true,
          fallbackEligible: true,
          cause: fallbackError,
          message: `ElevenLabs failed (${primaryError.message}) and Kokoro fallback is unavailable (${fallbackError.message}).`,
        });
        failedErr.primaryError = primaryError;
        throw failedErr;
      }
    }

    throw primaryError;
  }
}
