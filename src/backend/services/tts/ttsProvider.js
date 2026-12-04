/**
 * Server-Side TTS Provider Abstraction & Fallback Orchestrator
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] TTS Provider must only be accessed on the server side.");
}

import config from "@backend/config/env";
import { generateElevenLabsSpeech } from "@backend/services/tts/providers/elevenLabsProvider";
import { generateKokoroSpeech } from "@backend/services/tts/providers/kokoroProvider";
import { TTSError } from "@backend/services/tts/ttsError";
import { validateTtsProvider, validateTtsVoice } from "@backend/config/allowlists";
import {
  getAllowedElevenLabsVoiceIds,
  getUserElevenLabsVoices,
  resolveIndianPresetVoiceId,
} from "@backend/services/tts/elevenLabsVoices";
import { logger } from "@backend/utils/logger";

export { TTSError };

const CUSTOM_VOICE_ID_PATTERN = /^[a-zA-Z0-9_-]{10,64}$/;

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
 * Validates and resolves static allowlisted IDs, Indian `.env` / My Voices presets,
 * or custom synced ElevenLabs My Voices IDs.
 */
async function resolveRequestedVoice(voiceId, provider) {
  const staticCheck = validateTtsVoice(voiceId);

  if (staticCheck.valid) {
    if (staticCheck.isIndianPreset && staticCheck.preset) {
      const envDirect = config.elevenLabs.indianVoices?.[staticCheck.preset.presetKey];
      if (envDirect) {
        return { voiceId: envDirect, voiceProvider: "elevenlabs" };
      }

      const customVoices = await getUserElevenLabsVoices();
      const matchedId = resolveIndianPresetVoiceId(staticCheck.voiceId, customVoices);
      if (matchedId) {
        return { voiceId: matchedId, voiceProvider: "elevenlabs" };
      }

      throw new TTSError({
        provider: "elevenlabs",
        code: "VOICE_NOT_CONFIGURED",
        status: 400,
        retryable: false,
        fallbackEligible: false,
        message: `${staticCheck.preset.label} voice ID is not configured yet. Add ${staticCheck.preset.envVar} in .env.local or add it to ElevenLabs My Voices.`,
      });
    }

    return {
      voiceId: staticCheck.voiceId,
      voiceProvider: staticCheck.voiceProvider,
    };
  }

  // Check synced ElevenLabs "My Voices" or explicit Indian env IDs if format is safe
  const trimmed = typeof voiceId === "string" ? voiceId.trim() : "";
  if (CUSTOM_VOICE_ID_PATTERN.test(trimmed)) {
    const allowedIds = await getAllowedElevenLabsVoiceIds();
    if (allowedIds.includes(trimmed)) {
      return { voiceId: trimmed, voiceProvider: "elevenlabs" };
    }
  }

  throw new TTSError({
    provider,
    code: "invalid_voice",
    status: 400,
    retryable: false,
    fallbackEligible: false,
    message: "Unsupported voice ID selected.",
  });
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

  const resolvedVoice = await resolveRequestedVoice(voiceId, providerCheck.provider);

  const elevenLabsFn = adapters.elevenLabs || generateElevenLabsSpeech;
  const kokoroFn = adapters.kokoro || generateKokoroSpeech;

  const elevenLabsVoice =
    resolvedVoice.voiceProvider === "elevenlabs" ? resolvedVoice.voiceId : undefined;
  const kokoroVoice =
    resolvedVoice.voiceProvider === "kokoro" ? resolvedVoice.voiceId : undefined;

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
