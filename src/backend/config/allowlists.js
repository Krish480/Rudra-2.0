/**
 * AI Model & TTS Voice/Provider Allowlists
 * Rudra 2.0
 */

export const DEFAULT_AI_MODEL = "openrouter/free";

export const ALLOWED_AI_MODELS = [
  {
    id: "openrouter/free",
    label: "Auto (OpenRouter Free)",
    description: "Automatic free router",
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct:free",
    label: "Llama 3.3 70B",
    description: "Strong general reasoning (free)",
  },
  {
    id: "google/gemma-3-27b-it:free",
    label: "Gemma 3 27B",
    description: "Fast & balanced (free)",
  },
  {
    id: "mistralai/mistral-small-3.1-24b-instruct:free",
    label: "Mistral Small 3.1 24B",
    description: "Concise coding & chat (free)",
  },
];

const ALLOWED_AI_MODEL_IDS = new Set(ALLOWED_AI_MODELS.map((m) => m.id));

export function validateAiModel(model) {
  if (model === undefined || model === null || model === "") {
    return { valid: true, model: DEFAULT_AI_MODEL };
  }
  if (typeof model !== "string" || !ALLOWED_AI_MODEL_IDS.has(model.trim())) {
    return { valid: false, model: null };
  }
  return { valid: true, model: model.trim() };
}

export const DEFAULT_TTS_PROVIDER = "auto";

export const ALLOWED_TTS_PROVIDERS = ["auto", "elevenlabs", "kokoro"];

export const ELEVENLABS_VOICES = [
  { id: "default", label: "ElevenLabs Default", provider: "elevenlabs" },
  { id: "21m00Tcm4TlvDq8ikWAM", label: "Rachel (ElevenLabs)", provider: "elevenlabs" },
  { id: "EXAVITQu4vr4xnSDxMaL", label: "Sarah (ElevenLabs)", provider: "elevenlabs" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Liam (ElevenLabs)", provider: "elevenlabs" },
  { id: "pNInz6obpgDQGcFmaJgB", label: "Adam (ElevenLabs)", provider: "elevenlabs" },
];

export const KOKORO_VOICES = [
  { id: "am_adam", label: "Adam (Kokoro Local)", provider: "kokoro" },
  { id: "af_heart", label: "Heart (Kokoro Local)", provider: "kokoro" },
  { id: "af_bella", label: "Bella (Kokoro Local)", provider: "kokoro" },
  { id: "bm_george", label: "George (Kokoro Local)", provider: "kokoro" },
];

const ELEVENLABS_VOICE_IDS = new Set(ELEVENLABS_VOICES.map((v) => v.id));
const KOKORO_VOICE_IDS = new Set(KOKORO_VOICES.map((v) => v.id));

export function validateTtsProvider(provider) {
  if (provider === undefined || provider === null || provider === "") {
    return { valid: true, provider: DEFAULT_TTS_PROVIDER };
  }
  if (typeof provider !== "string") {
    return { valid: false, provider: null };
  }
  const normalized = provider.trim().toLowerCase();
  if (!ALLOWED_TTS_PROVIDERS.includes(normalized)) {
    return { valid: false, provider: null };
  }
  return { valid: true, provider: normalized };
}

export function validateTtsVoice(voiceId) {
  if (voiceId === undefined || voiceId === null || voiceId === "" || voiceId === "default") {
    return { valid: true, voiceId: null, voiceProvider: null };
  }
  if (typeof voiceId !== "string") {
    return { valid: false, voiceId: null, voiceProvider: null };
  }
  const trimmed = voiceId.trim();
  if (ELEVENLABS_VOICE_IDS.has(trimmed)) {
    return { valid: true, voiceId: trimmed, voiceProvider: "elevenlabs" };
  }
  if (KOKORO_VOICE_IDS.has(trimmed)) {
    return { valid: true, voiceId: trimmed, voiceProvider: "kokoro" };
  }
  return { valid: false, voiceId: null, voiceProvider: null };
}
