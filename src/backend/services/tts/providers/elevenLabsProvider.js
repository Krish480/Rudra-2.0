/**
 * ElevenLabs TTS Provider Adapter
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] ElevenLabs provider must only be accessed on the server side.");
}

import config from "@backend/config/env";
import { logger } from "@backend/utils/logger";
import { TTSError } from "@backend/services/tts/ttsError";

// Server-side in-memory cache for ElevenLabs Voice ID (TTL: 1 hour)
let cachedVoiceId = null;
let lastVoiceFetchTime = 0;
const VOICE_CACHE_TTL_MS = 60 * 60 * 1000;

/**
 * Resolves or fetches the default voice ID from ElevenLabs /v1/voices endpoint.
 */
export async function getOrFetchVoiceId() {
  const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";
  const now = Date.now();

  if (cachedVoiceId && now - lastVoiceFetchTime < VOICE_CACHE_TTL_MS) {
    return cachedVoiceId;
  }

  try {
    const voicesController = new AbortController();
    const voicesTimeout = setTimeout(() => voicesController.abort(), 3000);

    const voicesResponse = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: {
        "xi-api-key": config.elevenLabs.apiKey,
      },
      signal: voicesController.signal,
    });

    clearTimeout(voicesTimeout);

    if (voicesResponse.ok) {
      const voicesData = await voicesResponse.json();
      if (voicesData.voices && voicesData.voices.length > 0) {
        cachedVoiceId = voicesData.voices[0].voice_id;
        lastVoiceFetchTime = now;
        return cachedVoiceId;
      }
    } else {
      const errText = await voicesResponse.text().catch(() => "");
      logger.warn("ElevenLabs /v1/voices returned non-OK status", {
        status: voicesResponse.status,
        errorSnippet: errText.slice(0, 200),
      });
    }
  } catch (e) {
    logger.warn("ElevenLabs /v1/voices fetch failed or timed out", {
      error: e.message || e.code,
    });
  }

  return cachedVoiceId || DEFAULT_VOICE_ID;
}

function extractElevenLabsDetail(rawText) {
  if (!rawText) return { statusCodeStr: "", message: "" };
  try {
    const parsed = JSON.parse(rawText);
    const detail = parsed?.detail;
    if (typeof detail === "string") {
      return { statusCodeStr: "", message: detail };
    }
    if (detail && typeof detail === "object") {
      return {
        statusCodeStr: String(detail.status || ""),
        message: String(detail.message || ""),
      };
    }
    return { statusCodeStr: "", message: String(parsed?.message || rawText) };
  } catch {
    return { statusCodeStr: "", message: rawText };
  }
}

/**
 * Classifies ElevenLabs API errors into structured TTSError format.
 */
function classifyElevenLabsError(status, detailText, cause = null) {
  const { statusCodeStr, message: parsedMsg } = extractElevenLabsDetail(detailText);
  const combinedLower = `${statusCodeStr} ${parsedMsg} ${detailText || ""}`.toLowerCase();

  // Check quota / character limit before generic 401/429 handling (ElevenLabs sometimes uses 401 quota_exceeded)
  if (
    status === 402 ||
    statusCodeStr === "quota_exceeded" ||
    /quota_exceeded|character_limit|exceeds your quota|insufficient[_ ]credits|remaining credits/i.test(
      combinedLower
    )
  ) {
    return new TTSError({
      provider: "elevenlabs",
      code: combinedLower.includes("credit") ? "insufficient_credits" : "quota_exceeded",
      status: status === 402 ? 402 : status || 402,
      retryable: false,
      fallbackEligible: true,
      cause,
      message: "ElevenLabs character quota exceeded. Switch to Kokoro or Automatic Fallback in Settings.",
    });
  }

  if (status === 401) {
    return new TTSError({
      provider: "elevenlabs",
      code: "invalid_api_key",
      status: 401,
      retryable: false,
      fallbackEligible: false,
      cause,
      message: "ElevenLabs API key is invalid or missing.",
    });
  }

  if (status === 403) {
    return new TTSError({
      provider: "elevenlabs",
      code: "forbidden",
      status: 403,
      retryable: false,
      fallbackEligible: false,
      cause,
      message: "Access to ElevenLabs API resource is forbidden.",
    });
  }

  if (status === 429) {
    return new TTSError({
      provider: "elevenlabs",
      code: "rate_limit",
      status: 429,
      retryable: true,
      fallbackEligible: true,
      cause,
      message: "ElevenLabs rate limit exceeded. Please try again shortly.",
    });
  }

  if (status === 404 || combinedLower.includes("voice_not_found") || combinedLower.includes("voice not found")) {
    return new TTSError({
      provider: "elevenlabs",
      code: "voice_not_found",
      status: 404,
      retryable: false,
      fallbackEligible: true,
      cause,
      message: "Specified ElevenLabs voice ID was not found.",
    });
  }

  if (status && status >= 500) {
    return new TTSError({
      provider: "elevenlabs",
      code: "upstream_5xx",
      status,
      retryable: true,
      fallbackEligible: true,
      cause,
      message: `ElevenLabs upstream server error (Status ${status}).`,
    });
  }

  return new TTSError({
    provider: "elevenlabs",
    code: "unknown",
    status: status || null,
    retryable: false,
    fallbackEligible: true,
    cause,
    message: parsedMsg || detailText || "ElevenLabs speech generation failed.",
  });
}

/**
 * Generates speech using ElevenLabs API.
 */
export async function generateElevenLabsSpeech({ text, voiceId }) {
  const resolvedVoiceId = voiceId || (await getOrFetchVoiceId());

  const ttsController = new AbortController();
  const ttsTimeout = setTimeout(() => ttsController.abort(), 15000);

  let response;
  try {
    response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${resolvedVoiceId}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": config.elevenLabs.apiKey,
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2",
        }),
        signal: ttsController.signal,
      }
    );
  } catch (fetchErr) {
    clearTimeout(ttsTimeout);
    const isTimeout =
      fetchErr.name === "AbortError" || (fetchErr.message && fetchErr.message.includes("aborted"));
    throw new TTSError({
      provider: "elevenlabs",
      code: isTimeout ? "timeout" : "network_error",
      status: null,
      retryable: true,
      fallbackEligible: true,
      cause: fetchErr,
      message: isTimeout
        ? "ElevenLabs API request timed out after 15s."
        : "Network error reaching ElevenLabs API.",
    });
  } finally {
    clearTimeout(ttsTimeout);
  }

  if (!response.ok) {
    let errorDetails = "";
    try {
      errorDetails = await response.text();
    } catch {
      errorDetails = "Failed to parse error response body";
    }

    throw classifyElevenLabsError(response.status, errorDetails);
  }

  const audioBuffer = await response.arrayBuffer();

  return {
    audioBuffer,
    contentType: "audio/mpeg",
    provider: "elevenlabs",
  };
}
