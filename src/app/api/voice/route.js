import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { parseJsonBody, validateString } from "@backend/middleware/validation";
import { createRateLimiter, rateLimitResponse } from "@backend/middleware/rate-limit";
import { logger } from "@backend/utils/logger";
import { generateSpeech, TTSError } from "@backend/services/tts/ttsProvider";
import { validateTtsProvider, validateTtsVoice } from "@backend/config/allowlists";

// Rate limiter: 30 voice generation/preview requests per authenticated user per 15 minutes.
const voiceLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 30 });

function mapTTSErrorToResponse(error) {
  if (error.code === "invalid_input" || error.code === "invalid_provider" || error.code === "invalid_voice") {
    return {
      status: 400,
      code: "INVALID_VOICE_REQUEST",
      message: error.message,
    };
  }

  if (error.code === "all_providers_failed") {
    return {
      status: 502,
      code: "ALL_TTS_FAILED",
      message: error.message || "Both ElevenLabs and Kokoro local voice services failed.",
    };
  }

  if (error.provider === "kokoro") {
    return {
      status: 503,
      code: "KOKORO_UNAVAILABLE",
      message: error.message || "Kokoro local voice model is currently unavailable.",
    };
  }

  if (error.code === "quota_exceeded" || error.code === "insufficient_credits") {
    return {
      status: 402,
      code: "ELEVENLABS_QUOTA_EXCEEDED",
      message: error.message || "ElevenLabs character quota exceeded.",
    };
  }

  if (error.code === "rate_limit") {
    return {
      status: 429,
      code: "ELEVENLABS_RATE_LIMITED",
      message: error.message || "ElevenLabs rate limit exceeded.",
    };
  }

  if (error.code === "invalid_api_key" || error.code === "forbidden") {
    return {
      status: error.status || 401,
      code: "ELEVENLABS_AUTH_ERROR",
      message: error.message || "ElevenLabs API key is invalid or unauthorized.",
    };
  }

  return {
    status: error.status && error.status >= 400 ? error.status : 502,
    code: "TTS_UNAVAILABLE",
    message: error.message || "Voice generation service is currently unavailable.",
  };
}

export async function POST(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const { data, errorResponse } = await parseJsonBody(req);
    if (errorResponse) return errorResponse;

    const text = validateString(data.text, { minLength: 1, maxLength: 2000 });
    if (!text) {
      return NextResponse.json(
        { code: "INVALID_VOICE_REQUEST", message: "Valid text (max 2000 characters) is required for voice generation." },
        { status: 400 }
      );
    }

    const providerCheck = validateTtsProvider(data.provider);
    if (!providerCheck.valid) {
      return NextResponse.json(
        { code: "INVALID_VOICE_REQUEST", message: "Invalid TTS provider selected." },
        { status: 400 }
      );
    }

    const voiceCheck = validateTtsVoice(data.voiceId);
    if (!voiceCheck.valid) {
      return NextResponse.json(
        { code: "INVALID_VOICE_REQUEST", message: "Invalid voice ID selected." },
        { status: 400 }
      );
    }

    const limit = voiceLimiter.check(`voice:${auth.userId}`);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    const result = await generateSpeech({
      text,
      provider: providerCheck.provider,
      voiceId: voiceCheck.voiceId || undefined,
    });

    const headers = {
      "Content-Type": result.contentType,
      "X-TTS-Provider": result.provider || "unknown",
    };

    if (result.fallbackNotice) {
      headers["X-TTS-Fallback-Notice"] = result.fallbackNotice;
    }
    if (result.fallbackCode) {
      headers["X-TTS-Fallback-Code"] = result.fallbackCode;
    }

    return new Response(result.audioBuffer, { headers });
  } catch (error) {
    if (error instanceof TTSError) {
      logger.error("TTS Provider Error", {
        requestId,
        route: "/api/voice",
        provider: error.provider,
        code: error.code,
        status: error.status,
        retryable: error.retryable,
        fallbackEligible: error.fallbackEligible,
        error: error.message,
      });

      const mapped = mapTTSErrorToResponse(error);
      return NextResponse.json(
        {
          code: mapped.code,
          message: mapped.message,
          provider: error.provider,
        },
        { status: mapped.status }
      );
    }

    logger.error("Voice Generation Error", {
      requestId,
      route: "/api/voice",
      error: error.message || error.code,
    });
    return NextResponse.json(
      {
        code: "TTS_UNAVAILABLE",
        message: "Failed to process voice request. Please try again later.",
      },
      { status: 500 }
    );
  }
}
