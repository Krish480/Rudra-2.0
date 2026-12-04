/**
 * ElevenLabs "My Voices" Auto-Sync & Indian Preset Resolution
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] ElevenLabs voice sync must only be accessed on the server side.");
}

import config from "@backend/config/env";
import { logger } from "@backend/utils/logger";
import {
  ELEVENLABS_VOICES,
  INDIAN_VOICE_PRESETS,
} from "@backend/config/allowlists";

const VOICES_CACHE_TTL_MS = 5 * 60 * 1000;
const PLACEHOLDER_API_KEYS = new Set(["", "your_elevenlabs_api_key_here"]);

function getVoicesCacheStore() {
  if (!globalThis.__rudraElevenLabsVoicesCache) {
    globalThis.__rudraElevenLabsVoicesCache = {
      expiresAt: 0,
      apiKey: "",
      voices: [],
    };
  }
  return globalThis.__rudraElevenLabsVoicesCache;
}

export function inferVoiceRegion(voice) {
  const accent = String(voice?.labels?.accent || "").toLowerCase();
  const language = String(voice?.labels?.language || "").toLowerCase();
  const text = `${voice?.name || ""} ${voice?.description || ""} ${accent} ${language}`.toLowerCase();

  if (
    accent.includes("indian") ||
    language === "hi" ||
    language.includes("hindi") ||
    /\b(indian|hindi|hinglish|hindustani)\b/.test(text)
  ) {
    return "indian";
  }

  return "american";
}

function formatSyncedVoice(voice) {
  const region = inferVoiceRegion(voice);
  const rawAccent = voice?.labels?.accent;
  const accent = rawAccent
    ? rawAccent.charAt(0).toUpperCase() + rawAccent.slice(1)
    : region === "indian"
    ? "Indian"
    : "Custom";

  const rawLang = voice?.labels?.language;
  const language =
    region === "indian"
      ? "Hindi / Indian English"
      : rawLang
      ? rawLang.toUpperCase()
      : "English";

  return {
    id: voice.voice_id,
    label: voice.name || voice.voice_id,
    name: voice.name || voice.voice_id,
    category: voice.category || "custom",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region,
    accent,
    language,
    tone: voice?.labels?.descriptive || "Custom My Voices",
    description:
      voice.description ||
      "Synced automatically from your ElevenLabs My Voices account.",
    isCustom: true,
  };
}

/**
 * Fetches and caches (5 minutes) custom/cloned/library voices (`category !== 'premade'`)
 * from the authenticated ElevenLabs account. Returns [] when API key is missing or unreachable.
 */
export async function getUserElevenLabsVoices({ forceRefresh = false } = {}) {
  const apiKey = config.elevenLabs.apiKey;
  if (PLACEHOLDER_API_KEYS.has(apiKey)) {
    return [];
  }

  const cache = getVoicesCacheStore();
  const now = Date.now();
  if (!forceRefresh && cache.apiKey === apiKey && now < cache.expiresAt) {
    return cache.voices;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch("https://api.elevenlabs.io/v1/voices", {
      method: "GET",
      headers: { "xi-api-key": apiKey },
      signal: controller.signal,
    });

    if (!res.ok) {
      logger.warn("ElevenLabs My Voices sync returned non-OK status", { status: res.status });
      return cache.voices || [];
    }

    const data = await res.json().catch(() => ({}));
    const rawVoices = Array.isArray(data?.voices) ? data.voices : [];

    const customVoices = rawVoices
      .filter((v) => v && v.voice_id && String(v.category || "").toLowerCase() !== "premade")
      .map(formatSyncedVoice);

    cache.voices = customVoices;
    cache.apiKey = apiKey;
    cache.expiresAt = now + VOICES_CACHE_TTL_MS;

    return customVoices;
  } catch (err) {
    logger.warn("Failed to sync ElevenLabs My Voices", { error: err.message || err.code });
    return cache.voices || [];
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Resolves an Indian preset (e.g., "indian_raju") to its real ElevenLabs voice ID:
 * 1. Explicit env var (`ELEVENLABS_VOICE_RAJU`, etc.)
 * 2. Name match inside synced ElevenLabs "My Voices"
 * Returns `null` if unconfigured.
 */
export function resolveIndianPresetVoiceId(presetId, customVoices = []) {
  const preset = INDIAN_VOICE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;

  const envId = config.elevenLabs.indianVoices?.[preset.presetKey];
  if (envId) {
    return envId;
  }

  const tokens = preset.matchTokens || [preset.presetKey];
  const matchedCustom = (Array.isArray(customVoices) ? customVoices : []).find((cv) => {
    const nameLower = String(cv.name || cv.label || "").toLowerCase();
    return tokens.some((token) => nameLower.includes(token));
  });

  return matchedCustom ? matchedCustom.id : null;
}

/**
 * Returns map of static Indian preset IDs -> boolean (whether resolved via env or My Voices).
 */
export function getConfiguredIndianPresetMap(customVoices = []) {
  const map = {};
  for (const preset of INDIAN_VOICE_PRESETS) {
    map[preset.id] = Boolean(resolveIndianPresetVoiceId(preset.id, customVoices));
  }
  return map;
}

/**
 * Returns the merged list of all valid ElevenLabs voice IDs
 * (static studio presets + configured Indian env IDs + synced My Voices IDs).
 */
export async function getAllowedElevenLabsVoiceIds({ forceRefresh = false } = {}) {
  const ids = new Set(ELEVENLABS_VOICES.map((v) => v.id));

  for (const envVal of Object.values(config.elevenLabs.indianVoices || {})) {
    if (envVal) ids.add(envVal);
  }

  const customVoices = await getUserElevenLabsVoices({ forceRefresh });
  for (const cv of customVoices) {
    if (cv?.id) ids.add(cv.id);
  }

  return Array.from(ids);
}
