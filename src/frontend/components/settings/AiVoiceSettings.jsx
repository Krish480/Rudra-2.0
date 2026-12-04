"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import {
  AI_MODEL_OPTIONS,
  TTS_PROVIDER_OPTIONS,
  VOICE_OPTIONS,
  updateAiSettings,
  useAiSettings,
} from "@frontend/lib/aiSettings";

function SettingsFields({ compact = false }) {
  const { selectedModel, selectedTtsProvider, selectedVoice } = useAiSettings();

  const availableVoices = useMemo(() => {
    if (selectedTtsProvider === "kokoro") {
      return VOICE_OPTIONS.filter((v) => v.provider === "kokoro");
    }
    if (selectedTtsProvider === "elevenlabs") {
      return VOICE_OPTIONS.filter((v) => v.provider === "auto" || v.provider === "elevenlabs");
    }
    return VOICE_OPTIONS;
  }, [selectedTtsProvider]);

  const labelClass = compact
    ? "text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]"
    : "text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]";

  const selectClass =
    "neo-input w-full px-3 py-2 rounded-xl text-xs bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-color)] cursor-pointer";

  return (
    <div className={compact ? "space-y-3" : "grid grid-cols-1 md:grid-cols-3 gap-4"}>
      <div className="space-y-1.5">
        <label className={labelClass} htmlFor={`ai-model-${compact ? "pop" : "panel"}`}>
          AI Model
        </label>
        <select
          id={`ai-model-${compact ? "pop" : "panel"}`}
          value={selectedModel}
          onChange={(e) => updateAiSettings({ selectedModel: e.target.value })}
          className={selectClass}
        >
          {AI_MODEL_OPTIONS.map((m) => (
            <option key={m.id} value={m.id} className="bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
              {m.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label className={labelClass} htmlFor={`tts-provider-${compact ? "pop" : "panel"}`}>
          Voice Engine
        </label>
        <select
          id={`tts-provider-${compact ? "pop" : "panel"}`}
          value={selectedTtsProvider}
          onChange={(e) => updateAiSettings({ selectedTtsProvider: e.target.value })}
          className={selectClass}
        >
          {TTS_PROVIDER_OPTIONS.map((p) => (
            <option key={p.id} value={p.id} className="bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
              {p.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label className={labelClass} htmlFor={`tts-voice-${compact ? "pop" : "panel"}`}>
          Voice
        </label>
        <select
          id={`tts-voice-${compact ? "pop" : "panel"}`}
          value={selectedVoice}
          onChange={(e) => updateAiSettings({ selectedVoice: e.target.value })}
          className={selectClass}
        >
          {availableVoices.map((v) => (
            <option key={v.id} value={v.id} className="bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
              {v.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/**
 * AI & Voice Settings Control
 * - variant="popover": compact header button + dropdown popover
 * - variant="panel": inline settings card for ProfileView
 */
export default function AiVoiceSettings({ variant = "popover" }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (variant !== "popover" || !open) return;

    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [variant, open]);

  if (variant === "panel") {
    return (
      <div className="glass-card p-5 sm:p-6 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 mb-6 space-y-4">
        <div>
          <h3 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
            AI &amp; Voice Preferences
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Choose your preferred OpenRouter model and TTS voice engine. Saved automatically on this device.
          </p>
        </div>
        <SettingsFields compact={false} />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className={`w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--bg-card)] border transition-all duration-300 hover:scale-105 active:scale-95 shadow-sm cursor-pointer select-none ${
          open
            ? "border-[var(--accent-color)] text-[var(--accent-color)] shadow-[0_0_12px_var(--accent-glow)]"
            : "border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--accent-color)] hover:text-[var(--accent-color)]"
        }`}
        title="AI & Voice Settings"
        aria-label="AI and Voice Settings"
        aria-expanded={open}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-sidebar)]/95 backdrop-blur-xl p-4 shadow-2xl z-50 animate-fade-in">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-[var(--border-color)]">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              AI &amp; Voice Settings
            </span>
            <button
              onClick={() => setOpen(false)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Close settings"
            >
              ✕
            </button>
          </div>
          <SettingsFields compact={true} />
        </div>
      )}
    </div>
  );
}
