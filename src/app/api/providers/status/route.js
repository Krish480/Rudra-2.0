import { NextResponse } from "next/server";
import config from "@backend/config/env";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { logger } from "@backend/utils/logger";
import { getKokoroHealth } from "@backend/services/tts/providers/kokoroProvider";
import {
  getConfiguredIndianPresetMap,
  getUserElevenLabsVoices,
} from "@backend/services/tts/elevenLabsVoices";
import { verifyGeminiStatus } from "@backend/services/ai/geminiClient";

const STATUS_CACHE_TTL_MS = 60 * 1000;
const PLACEHOLDER_KEYS = new Set([
  "",
  "your_elevenlabs_api_key_here",
  "your_openrouter_api_key_here",
  "your_gemini_api_key_here",
]);

function getCacheStore() {
  if (!globalThis.__rudraProviderStatusCache) {
    globalThis.__rudraProviderStatusCache = {
      expiresAt: 0,
      payload: null,
    };
  }
  return globalThis.__rudraProviderStatusCache;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function checkElevenLabsStatus({ forceRefresh = false } = {}) {
  const apiKey = config.elevenLabs.apiKey;
  if (PLACEHOLDER_KEYS.has(apiKey)) {
    return {
      configured: false,
      status: "not_configured",
      characterCount: null,
      characterLimit: null,
      remainingCharacters: null,
      customVoices: [],
      configuredPresets: getConfiguredIndianPresetMap([]),
    };
  }

  try {
    const [res, customVoices] = await Promise.all([
      fetchWithTimeout("https://api.elevenlabs.io/v1/user/subscription", {
        headers: { "xi-api-key": apiKey },
      }),
      getUserElevenLabsVoices({ forceRefresh }),
    ]);

    const configuredPresets = getConfiguredIndianPresetMap(customVoices);

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      const characterCount = Number(data?.character_count ?? 0);
      const characterLimit = Number(data?.character_limit ?? 0);
      const remainingCharacters = Math.max(0, characterLimit - characterCount);

      return {
        configured: true,
        status: characterLimit > 0 && remainingCharacters <= 0 ? "quota_exceeded" : "ok",
        characterCount,
        characterLimit,
        remainingCharacters,
        tier: data?.tier || null,
        customVoices,
        configuredPresets,
      };
    }

    const errText = await res.text().catch(() => "");
    if (res.status === 402 || res.status === 429 || /quota/i.test(errText)) {
      return {
        configured: true,
        status: "quota_exceeded",
        characterCount: null,
        characterLimit: null,
        remainingCharacters: 0,
        customVoices,
        configuredPresets,
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        configured: true,
        status: "invalid_key",
        characterCount: null,
        characterLimit: null,
        remainingCharacters: null,
        customVoices,
        configuredPresets,
      };
    }

    return {
      configured: true,
      status: "error",
      characterCount: null,
      characterLimit: null,
      remainingCharacters: null,
      detail: `Status ${res.status}`,
      customVoices,
      configuredPresets,
    };
  } catch (err) {
    return {
      configured: true,
      status: "unreachable",
      characterCount: null,
      characterLimit: null,
      remainingCharacters: null,
      detail: err.message || "Network check timed out",
      customVoices: [],
      configuredPresets: getConfiguredIndianPresetMap([]),
    };
  }
}

async function checkOpenRouterStatus() {
  const apiKey = config.openRouter.apiKey;
  if (PLACEHOLDER_KEYS.has(apiKey)) {
    return {
      configured: false,
      status: "not_configured",
      limitRemaining: null,
      usage: null,
    };
  }

  try {
    const res = await fetchWithTimeout("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      const info = json?.data || json || {};
      const limitRemaining =
        info.limit_remaining !== undefined && info.limit_remaining !== null
          ? Number(info.limit_remaining)
          : null;
      const usage = info.usage !== undefined && info.usage !== null ? Number(info.usage) : null;

      return {
        configured: true,
        status: limitRemaining !== null && limitRemaining <= 0 ? "quota_exceeded" : "ok",
        limitRemaining,
        usage,
        isFreeTier: Boolean(info.is_free_tier),
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        configured: true,
        status: "invalid_key",
        limitRemaining: null,
        usage: null,
      };
    }

    if (res.status === 402 || res.status === 429) {
      return {
        configured: true,
        status: "quota_exceeded",
        limitRemaining: 0,
        usage: null,
      };
    }

    return {
      configured: true,
      status: "error",
      limitRemaining: null,
      usage: null,
      detail: `Status ${res.status}`,
    };
  } catch (err) {
    return {
      configured: true,
      status: "unreachable",
      limitRemaining: null,
      usage: null,
      detail: err.message || "Network check timed out",
    };
  }
}

export async function GET(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req);
    if (auth.errorResponse) return auth.errorResponse;

    const url = new URL(req.url);
    const forceRefresh = url.searchParams.get("refresh") === "1";

    const cache = getCacheStore();
    const now = Date.now();
    if (!forceRefresh && cache.payload && now < cache.expiresAt) {
      return NextResponse.json({
        ...cache.payload,
        cached: true,
      });
    }

    const [elevenlabs, openrouter, gemini] = await Promise.all([
      checkElevenLabsStatus({ forceRefresh }),
      checkOpenRouterStatus(),
      verifyGeminiStatus({ forceRefresh }),
    ]);
    const kokoro = getKokoroHealth();

    const payload = {
      checkedAt: new Date(now).toISOString(),
      elevenlabs,
      kokoro,
      openrouter,
      gemini,
      providers: {
        elevenlabs,
        kokoro,
        openrouter,
        gemini,
      },
    };

    cache.payload = payload;
    cache.expiresAt = now + STATUS_CACHE_TTL_MS;

    return NextResponse.json({
      ...payload,
      cached: false,
    });
  } catch (error) {
    logger.error("Provider Status Endpoint Error", {
      requestId,
      route: "/api/providers/status",
      error: error.message || error.code,
    });
    return NextResponse.json(
      { message: "Failed to check provider status." },
      { status: 500 }
    );
  }
}
