"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEYS = {
  model: "rudra_selected_model",
  ttsProvider: "rudra_tts_provider",
  legacyTtsProvider: "rudra_selected_tts_provider",
  voice: "rudra_selected_voice",
};

const SETTINGS_EVENT = "rudra-ai-settings-change";
const CUSTOM_VOICE_ID_REGEX = /^[a-zA-Z0-9_-]{10,64}$/;

export const DEFAULT_AI_SETTINGS = {
  selectedModel: "openrouter/free",
  selectedTtsProvider: "auto",
  selectedVoice: "default",
};

export const AI_MODEL_OPTIONS = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    provider: "Google Gemini",
    providerId: "gemini",
    webSearch: true,
    badge: "Live Web Search",
    latency: "~0.6s TTFT",
    contextWindow: "1M ctx",
    description: "Real-time Google Search grounding with fast responses up to today's news and docs.",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    provider: "Google Gemini",
    providerId: "gemini",
    webSearch: true,
    badge: "Deep Reasoning + Search",
    latency: "~1.2s TTFT",
    contextWindow: "1M ctx",
    description: "Complex engineering & research reasoning grounded in live Google Search results.",
  },
  {
    id: "openrouter/free",
    label: "Auto Router",
    provider: "OpenRouter",
    providerId: "openrouter",
    webSearch: false,
    badge: "Auto Routing",
    latency: "~0.8s TTFT",
    contextWindow: "Dynamic",
    description: "Intelligently routes each prompt to the best available free reasoning or chat endpoint.",
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct:free",
    label: "Llama 3.3 70B",
    provider: "Meta · OpenRouter",
    providerId: "openrouter",
    webSearch: false,
    badge: "Complex Reasoning",
    latency: "~1.4s TTFT",
    contextWindow: "128k ctx",
    description: "Deep analytical reasoning, structured architecture planning, and nuanced long-form synthesis.",
  },
  {
    id: "google/gemma-3-27b-it:free",
    label: "Gemma 3 27B",
    provider: "Google · OpenRouter",
    providerId: "openrouter",
    webSearch: false,
    badge: "Multimodal & Fast",
    latency: "~0.9s TTFT",
    contextWindow: "128k ctx",
    description: "Crisp explanations, balanced instruction following, and responsive everyday conversation.",
  },
  {
    id: "mistralai/mistral-small-3.1-24b-instruct:free",
    label: "Mistral Small 3.1",
    provider: "Mistral AI · OpenRouter",
    providerId: "openrouter",
    webSearch: false,
    badge: "Low-Latency Code",
    latency: "~0.7s TTFT",
    contextWindow: "96k ctx",
    description: "Ultra-responsive coding assistance, refactoring, and concise technical answers.",
  },
];

export const TTS_PROVIDER_OPTIONS = [
  {
    id: "auto",
    label: "Automatic Fallback",
    engineLabel: "Auto Neural",
    description: "Prefers ElevenLabs cloud synthesis and falls back seamlessly to Kokoro local neural TTS.",
  },
  {
    id: "elevenlabs",
    label: "ElevenLabs Neural",
    engineLabel: "ElevenLabs Neural",
    description: "Expressive studio-grade cloud voice synthesis with natural breath and cadence.",
  },
  {
    id: "kokoro",
    label: "Kokoro ONNX",
    engineLabel: "Kokoro ONNX",
    description: "Fast, private local ONNX neural voice generation with zero external quota usage.",
  },
];

export const VOICE_OPTIONS = [
  // Indian Voices
  {
    id: "indian_raju",
    presetKey: "raju",
    envVar: "ELEVENLABS_VOICE_RAJU",
    matchTokens: ["raju"],
    label: "Raju",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "indian",
    accent: "Indian",
    language: "Hindi / Indian English",
    tone: "Clear, Natural & Warm",
    description: "Warm Hindi and Indian English delivery crafted for natural daily dialogue.",
  },
  {
    id: "indian_monika",
    presetKey: "monika",
    envVar: "ELEVENLABS_VOICE_MONIKA",
    matchTokens: ["monika"],
    label: "Monika Sogam",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "indian",
    accent: "Indian",
    language: "Hindi / Indian English",
    tone: "Expressive & Conversational",
    description: "Lively, expressive conversational cadence suited for interactive voice sessions.",
  },
  {
    id: "indian_anil",
    presetKey: "anil",
    envVar: "ELEVENLABS_VOICE_ANIL",
    matchTokens: ["anil", "p k anil", "pk anil"],
    label: "P K Anil",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "indian",
    accent: "Indian",
    language: "Hindi / Indian English",
    tone: "Clear & Neutral",
    description: "Composed, articulate diction tailored for technical explanations and briefings.",
  },
  {
    id: "indian_pari",
    presetKey: "pari",
    envVar: "ELEVENLABS_VOICE_PARI",
    matchTokens: ["pari"],
    label: "Pari M",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "indian",
    accent: "Indian",
    language: "Hindi / Indian English",
    tone: "Relatable & Friendly",
    description: "Friendly, relatable Hindi and Hinglish voice with smooth pacing.",
  },
  {
    id: "indian_anika",
    presetKey: "anika",
    envVar: "ELEVENLABS_VOICE_ANIKA",
    matchTokens: ["anika"],
    label: "Anika",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "indian",
    accent: "Indian",
    language: "Hindi / Indian English",
    tone: "Naturally Warm",
    description: "Soft, engaging neural tone with natural warmth for calm guidance.",
  },
  {
    id: "indian_mahi",
    presetKey: "mahi",
    envVar: "ELEVENLABS_VOICE_MAHI",
    matchTokens: ["mahi"],
    label: "Mahi",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "indian",
    accent: "Indian",
    language: "Hindi / Indian English",
    tone: "Calm & Conversational",
    description: "Steady and relaxed conversational timbre across Hindi and English.",
  },

  // American & Global Voices
  {
    id: "default",
    label: "Default Studio Voice",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "american",
    accent: "Neutral Studio",
    language: "English",
    tone: "Balanced, articulate",
    description: "Rudra's primary studio preset configured for crisp daily conversation.",
  },
  {
    id: "21m00Tcm4TlvDq8ikWAM",
    label: "Rachel",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "american",
    accent: "American",
    language: "English",
    tone: "Calm, narrative",
    description: "Warm, composed delivery suited for thoughtful walkthroughs and reading.",
  },
  {
    id: "EXAVITQu4vr4xnSDxMaL",
    label: "Sarah",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "american",
    accent: "American",
    language: "English",
    tone: "Soft, conversational",
    description: "Natural, approachable tone ideal for casual dialogue and brainstorming.",
  },
  {
    id: "TX3LPaxmHKxFdv7VOQHJ",
    label: "Liam",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "american",
    accent: "American",
    language: "English",
    tone: "Focused, crisp",
    description: "Direct and articulate baritone voice tuned for technical briefings.",
  },
  {
    id: "pNInz6obpgDQGcFmaJgB",
    label: "Adam",
    provider: "elevenlabs",
    engineLabel: "ElevenLabs Neural",
    region: "american",
    accent: "American",
    language: "English",
    tone: "Deep, authoritative",
    description: "Resonant studio voice with clear diction for structured explanations.",
  },
  {
    id: "am_adam",
    label: "Adam",
    provider: "kokoro",
    engineLabel: "Kokoro ONNX",
    region: "american",
    accent: "American",
    language: "English",
    tone: "Warm, grounded",
    description: "Steady male neural timbre running cleanly on local ONNX inference.",
  },
  {
    id: "af_heart",
    label: "Heart",
    provider: "kokoro",
    engineLabel: "Kokoro ONNX",
    region: "american",
    accent: "American",
    language: "English",
    tone: "Expressive, bright",
    description: "Signature high-clarity Kokoro voice with natural phrasing.",
  },
  {
    id: "af_bella",
    label: "Bella",
    provider: "kokoro",
    engineLabel: "Kokoro ONNX",
    region: "american",
    accent: "American",
    language: "English",
    tone: "Clear, lively",
    description: "Upbeat and crisp neural cadence for interactive Q&A.",
  },
  {
    id: "bm_george",
    label: "George",
    provider: "kokoro",
    engineLabel: "Kokoro ONNX",
    region: "american",
    accent: "British",
    language: "English (UK)",
    tone: "Measured, classic",
    description: "Composed British studio timbre for calm, deliberate responses.",
  },
];

const MODEL_ID_SET = new Set(AI_MODEL_OPTIONS.map((item) => item.id));
const PROVIDER_ID_SET = new Set(TTS_PROVIDER_OPTIONS.map((item) => item.id));
const VOICE_ID_SET = new Set(VOICE_OPTIONS.map((item) => item.id));

function isValidVoiceSelection(candidate) {
  if (typeof candidate !== "string" || !candidate.trim()) return false;
  return VOICE_ID_SET.has(candidate) || CUSTOM_VOICE_ID_REGEX.test(candidate);
}

function sanitizeSettings(candidate) {
  const modelCandidate = candidate?.selectedModel ?? candidate?.model;
  const providerCandidate = candidate?.selectedTtsProvider ?? candidate?.ttsProvider;
  const voiceCandidate = candidate?.selectedVoice ?? candidate?.voiceId;

  const selectedModel = MODEL_ID_SET.has(modelCandidate)
    ? modelCandidate
    : DEFAULT_AI_SETTINGS.selectedModel;
  const selectedTtsProvider = PROVIDER_ID_SET.has(providerCandidate)
    ? providerCandidate
    : DEFAULT_AI_SETTINGS.selectedTtsProvider;
  const selectedVoice = isValidVoiceSelection(voiceCandidate)
    ? voiceCandidate
    : DEFAULT_AI_SETTINGS.selectedVoice;

  return { selectedModel, selectedTtsProvider, selectedVoice };
}

export function getAiSettings() {
  if (typeof window === "undefined") {
    return { ...DEFAULT_AI_SETTINGS };
  }

  try {
    const selectedModel = window.localStorage.getItem(STORAGE_KEYS.model);
    const selectedTtsProvider =
      window.localStorage.getItem(STORAGE_KEYS.ttsProvider) ||
      window.localStorage.getItem(STORAGE_KEYS.legacyTtsProvider);
    const selectedVoice = window.localStorage.getItem(STORAGE_KEYS.voice);

    return sanitizeSettings({ selectedModel, selectedTtsProvider, selectedVoice });
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function updateAiSettings(partial) {
  const current = getAiSettings();
  const next = sanitizeSettings({ ...current, ...partial });

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEYS.model, next.selectedModel);
      window.localStorage.setItem(STORAGE_KEYS.ttsProvider, next.selectedTtsProvider);
      window.localStorage.setItem(STORAGE_KEYS.voice, next.selectedVoice);
    } catch {
      // Ignore storage quota or private browsing errors
    }

    window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: next }));
  }

  return next;
}

export function useAiSettings() {
  const [settings, setSettings] = useState(DEFAULT_AI_SETTINGS);

  useEffect(() => {
    const sync = () => setSettings(getAiSettings());
    sync();

    window.addEventListener(SETTINGS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SETTINGS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((partial) => {
    const next = updateAiSettings(partial);
    setSettings(next);
    return next;
  }, []);

  return {
    selectedModel: settings.selectedModel,
    selectedTtsProvider: settings.selectedTtsProvider,
    selectedVoice: settings.selectedVoice,
    updateSettings: update,
    modelOptions: AI_MODEL_OPTIONS,
    providerOptions: TTS_PROVIDER_OPTIONS,
    voiceOptions: VOICE_OPTIONS,
  };
}
