"use client";

import { useSyncExternalStore } from "react";

export const AI_MODEL_OPTIONS = [
  { id: "openrouter/free", label: "Auto (OpenRouter Free)" },
  { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (Free)" },
  { id: "google/gemma-3-27b-it:free", label: "Gemma 3 27B (Free)" },
  { id: "mistralai/mistral-small-3.1-24b-instruct:free", label: "Mistral Small 3.1 24B (Free)" },
];

export const TTS_PROVIDER_OPTIONS = [
  { id: "auto", label: "Auto (ElevenLabs → Kokoro)" },
  { id: "elevenlabs", label: "ElevenLabs Only" },
  { id: "kokoro", label: "Kokoro Local Only" },
];

export const VOICE_OPTIONS = [
  { id: "default", label: "Default Account Voice", provider: "auto" },
  { id: "21m00Tcm4TlvDq8ikWAM", label: "Rachel (ElevenLabs)", provider: "elevenlabs" },
  { id: "EXAVITQu4vr4xnSDxMaL", label: "Sarah (ElevenLabs)", provider: "elevenlabs" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Liam (ElevenLabs)", provider: "elevenlabs" },
  { id: "pNInz6obpgDQGcFmaJgB", label: "Adam (ElevenLabs)", provider: "elevenlabs" },
  { id: "am_adam", label: "Adam (Kokoro Local)", provider: "kokoro" },
  { id: "af_heart", label: "Heart (Kokoro Local)", provider: "kokoro" },
  { id: "af_bella", label: "Bella (Kokoro Local)", provider: "kokoro" },
  { id: "bm_george", label: "George (Kokoro Local)", provider: "kokoro" },
];

const KEYS = {
  model: "rudra_selected_model",
  provider: "rudra_selected_tts_provider",
  voice: "rudra_selected_voice",
};

const DEFAULT_SETTINGS = {
  selectedModel: "openrouter/free",
  selectedTtsProvider: "auto",
  selectedVoice: "default",
};

const VALID_MODELS = new Set(AI_MODEL_OPTIONS.map((m) => m.id));
const VALID_PROVIDERS = new Set(TTS_PROVIDER_OPTIONS.map((p) => p.id));
const VALID_VOICES = new Set(VOICE_OPTIONS.map((v) => v.id));

let cachedRawSignature = "";
let cachedSnapshot = DEFAULT_SETTINGS;

function readValidatedSettings() {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;

  const rawModel = localStorage.getItem(KEYS.model) || DEFAULT_SETTINGS.selectedModel;
  const rawProvider = localStorage.getItem(KEYS.provider) || DEFAULT_SETTINGS.selectedTtsProvider;
  const rawVoice = localStorage.getItem(KEYS.voice) || DEFAULT_SETTINGS.selectedVoice;

  const sig = `${rawModel}|${rawProvider}|${rawVoice}`;
  if (sig === cachedRawSignature) {
    return cachedSnapshot;
  }

  cachedRawSignature = sig;
  cachedSnapshot = {
    selectedModel: VALID_MODELS.has(rawModel) ? rawModel : DEFAULT_SETTINGS.selectedModel,
    selectedTtsProvider: VALID_PROVIDERS.has(rawProvider) ? rawProvider : DEFAULT_SETTINGS.selectedTtsProvider,
    selectedVoice: VALID_VOICES.has(rawVoice) ? rawVoice : DEFAULT_SETTINGS.selectedVoice,
  };
  return cachedSnapshot;
}

function subscribe(callback) {
  window.addEventListener("storage", callback);
  window.addEventListener("rudra-settings-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("rudra-settings-change", callback);
  };
}

function getServerSnapshot() {
  return DEFAULT_SETTINGS;
}

export function getAiSettings() {
  return readValidatedSettings();
}

export function updateAiSettings(partial) {
  if (typeof window === "undefined") return;

  if (partial.selectedModel && VALID_MODELS.has(partial.selectedModel)) {
    localStorage.setItem(KEYS.model, partial.selectedModel);
  }
  if (partial.selectedTtsProvider && VALID_PROVIDERS.has(partial.selectedTtsProvider)) {
    localStorage.setItem(KEYS.provider, partial.selectedTtsProvider);

    // Keep voice compatible when switching to an explicit provider
    const currentVoice = partial.selectedVoice || localStorage.getItem(KEYS.voice) || "default";
    const voiceMeta = VOICE_OPTIONS.find((v) => v.id === currentVoice);
    if (partial.selectedTtsProvider === "kokoro" && voiceMeta?.provider !== "kokoro") {
      localStorage.setItem(KEYS.voice, "am_adam");
    } else if (partial.selectedTtsProvider === "elevenlabs" && voiceMeta?.provider === "kokoro") {
      localStorage.setItem(KEYS.voice, "default");
    }
  }
  if (partial.selectedVoice && VALID_VOICES.has(partial.selectedVoice)) {
    localStorage.setItem(KEYS.voice, partial.selectedVoice);
  }

  cachedRawSignature = "";
  window.dispatchEvent(new Event("rudra-settings-change"));
}

export function useAiSettings() {
  return useSyncExternalStore(subscribe, readValidatedSettings, getServerSnapshot);
}
