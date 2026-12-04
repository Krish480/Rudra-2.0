"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import VoicePreviewVisualizer from "@frontend/components/settings/VoicePreviewVisualizer";
import UserAvatar from "@frontend/components/auth/UserAvatar";
import { useTheme } from "@frontend/lib/theme";
import {
  AI_MODEL_OPTIONS,
  TTS_PROVIDER_OPTIONS,
  VOICE_OPTIONS,
  updateAiSettings,
  useAiSettings,
} from "@frontend/lib/aiSettings";

const PREVIEW_SAMPLE_TEXT =
  "Namaste! I am Rudra, your personal AI assistant. How can we build together today?";

export default function SettingsView() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { selectedModel, selectedTtsProvider, selectedVoice } = useAiSettings();

  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Voice preview state
  const [previewVoiceId, setPreviewVoiceId] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [analyserNode, setAnalyserNode] = useState(null);

  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const objectUrlRef = useRef(null);
  const abortControllerRef = useRef(null);
  const isMountedRef = useRef(true);

  const stopPreview = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (isMountedRef.current) {
      setPreviewLoading(false);
      setPreviewPlaying(false);
      setPreviewVoiceId(null);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    const checkAuth = async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          const data = await res.json();
          if (isMountedRef.current) setUser(data);
        } else {
          router.push("/login");
        }
      } catch {
        router.push("/login");
      } finally {
        if (isMountedRef.current) setAuthChecked(true);
      }
    };

    checkAuth();

    return () => {
      isMountedRef.current = false;
      stopPreview();
      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch {
          /* noop */
        }
        sourceNodeRef.current = null;
      }
      if (analyserRef.current) {
        try {
          analyserRef.current.disconnect();
        } catch {
          /* noop */
        }
        analyserRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [router, stopPreview]);

  const ensureAudioGraph = useCallback((audioEl) => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    if (!analyserRef.current) {
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;
    }
    if (!sourceNodeRef.current) {
      const source = audioCtxRef.current.createMediaElementSource(audioEl);
      source.connect(analyserRef.current);
      analyserRef.current.connect(audioCtxRef.current.destination);
      sourceNodeRef.current = source;
    }

    return analyserRef.current;
  }, []);

  const handleSelectVoice = (voice) => {
    updateAiSettings({
      selectedVoice: voice.id,
      selectedTtsProvider: voice.id === "default" ? "auto" : voice.provider,
    });
  };

  const handlePreviewVoice = async (e, voice) => {
    e.stopPropagation();

    // Toggle off if clicking Stop on the active preview
    if (previewVoiceId === voice.id && (previewPlaying || previewLoading)) {
      stopPreview();
      return;
    }

    stopPreview();
    setPreviewError("");
    setPreviewVoiceId(voice.id);
    setPreviewLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const previewProvider =
        voice.id === "default" ? selectedTtsProvider : voice.provider;

      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: PREVIEW_SAMPLE_TEXT,
          provider: previewProvider,
          voiceId: voice.id,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || "Failed to generate voice preview.");
      }

      const contentType = res.headers.get("content-type") || "audio/mpeg";
      const audioBuffer = await res.arrayBuffer();
      if (controller.signal.aborted || !isMountedRef.current) return;

      const blob = new Blob([audioBuffer], { type: contentType });
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      const analyser = ensureAudioGraph(audio);
      setAnalyserNode(analyser);

      audio.src = url;
      audio.onended = () => {
        if (!isMountedRef.current) return;
        setPreviewPlaying(false);
        setPreviewVoiceId(null);
        if (objectUrlRef.current === url) {
          URL.revokeObjectURL(url);
          objectUrlRef.current = null;
        }
      };
      audio.onerror = () => {
        if (!isMountedRef.current) return;
        setPreviewPlaying(false);
        setPreviewVoiceId(null);
        setPreviewError("Could not play generated preview audio.");
        if (objectUrlRef.current === url) {
          URL.revokeObjectURL(url);
          objectUrlRef.current = null;
        }
      };

      await audio.play();
      if (isMountedRef.current) {
        setPreviewLoading(false);
        setPreviewPlaying(true);
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      if (isMountedRef.current) {
        setPreviewLoading(false);
        setPreviewPlaying(false);
        setPreviewVoiceId(null);
        setPreviewError(err.message || "Voice preview failed.");
      }
    }
  };

  if (!authChecked) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center futuristic-bg bg-[var(--bg-main)]">
        <div className="flex flex-col items-center gap-3 select-none">
          <svg className="animate-spin h-8 w-8 text-[var(--accent-color)]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            Loading Settings...
          </span>
        </div>
      </div>
    );
  }

  const activeVisualizerVoice =
    VOICE_OPTIONS.find((v) => v.id === (previewVoiceId || selectedVoice)) || VOICE_OPTIONS[0];

  return (
    <div className="h-[100dvh] w-full overflow-y-auto futuristic-bg bg-[var(--bg-main)] scrollbar-thin">
      {/* Ambient background glow */}
      <div className="fixed top-1/4 left-1/4 w-72 h-72 bg-orange-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-1/4 right-1/4 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-color)] backdrop-blur-md bg-[var(--bg-header)]">
        <div className="max-w-3xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]/70 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-color)]/45 transition-colors min-h-[38px]"
          >
            <span>←</span>
            <span>Back to Chat</span>
          </Link>

          <div className="flex items-center gap-2">
            <div className="relative w-6 h-6">
              <Image src="/Rudra logo.png" fill className="object-contain" alt="Rudra" />
            </div>
            <h1 className="text-sm sm:text-base font-bold tracking-wide text-[var(--text-primary)]">
              Settings
            </h1>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-3xl mx-auto px-4 py-6 space-y-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {/* 1. Appearance (Theme) */}
        <section className="glass-card rounded-2xl p-5 sm:p-6 border border-[var(--border-color)] bg-[var(--bg-card)]/40 space-y-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Appearance
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Choose how Rudra 2.0 looks across your workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Dark Mode Card */}
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                theme === "dark"
                  ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10 shadow-[0_0_16px_var(--accent-glow)]"
                  : "border-[var(--border-color)] bg-black/15 hover:border-[var(--accent-color)]/40"
              }`}
            >
              <div className="rounded-xl p-3 mb-3 bg-[#090B10] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="w-8 h-1.5 rounded-full bg-[#FE7B2B]" />
                  <span className="w-2 h-2 rounded-full bg-white/30" />
                </div>
                <div className="w-3/4 h-2 rounded bg-white/15" />
                <div className="w-1/2 h-2 rounded bg-white/10" />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">🌙 Dark Mode</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Obsidian &amp; warm amber</div>
                </div>
                {theme === "dark" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[var(--accent-color)] text-white">
                    Active
                  </span>
                )}
              </div>
            </button>

            {/* Light Mode Card */}
            <button
              type="button"
              onClick={() => setTheme("light")}
              className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                theme === "light"
                  ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10 shadow-[0_0_16px_var(--accent-glow)]"
                  : "border-[var(--border-color)] bg-black/15 hover:border-[var(--accent-color)]/40"
              }`}
            >
              <div className="rounded-xl p-3 mb-3 bg-[#F8FAFC] border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="w-8 h-1.5 rounded-full bg-[#E35D10]" />
                  <span className="w-2 h-2 rounded-full bg-slate-300" />
                </div>
                <div className="w-3/4 h-2 rounded bg-slate-300" />
                <div className="w-1/2 h-2 rounded bg-slate-200" />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">☀️ Light Mode</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Clean daylight slate</div>
                </div>
                {theme === "light" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[var(--accent-color)] text-white">
                    Active
                  </span>
                )}
              </div>
            </button>
          </div>
        </section>

        {/* 2. AI Model Selection */}
        <section className="glass-card rounded-2xl p-5 sm:p-6 border border-[var(--border-color)] bg-[var(--bg-card)]/40 space-y-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              AI Model Selection
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Select the OpenRouter model used for streaming chat and Presence responses.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {AI_MODEL_OPTIONS.map((model) => {
              const isSelected = selectedModel === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => updateAiSettings({ selectedModel: model.id })}
                  className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                    isSelected
                      ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10"
                      : "border-[var(--border-color)] bg-black/15 hover:border-[var(--accent-color)]/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {model.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0 ${
                        isSelected
                          ? "bg-[var(--accent-color)] text-white"
                          : "bg-white/[0.06] text-[var(--text-muted)]"
                      }`}
                    >
                      {model.tag}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {model.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Voice & Audio Studio (with Live Graphic Preview) */}
        <section className="glass-card rounded-2xl p-5 sm:p-6 border border-[var(--border-color)] bg-[var(--bg-card)]/40 space-y-5">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Voice &amp; Audio Studio
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Preview voices live before selecting your preferred assistant voice and synthesis engine.
            </p>
          </div>

          {/* Live Graphic Audio Visualizer */}
          <VoicePreviewVisualizer
            voiceName={activeVisualizerVoice.label}
            providerLabel={activeVisualizerVoice.providerLabel}
            isPlaying={previewPlaying}
            isLoading={previewLoading}
            analyserNode={analyserNode}
            onStop={stopPreview}
          />

          {previewError && (
            <div className="p-3 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs flex items-center justify-between gap-2">
              <span>⚠️ {previewError}</span>
              <button
                type="button"
                onClick={() => setPreviewError("")}
                className="font-bold opacity-75 hover:opacity-100 cursor-pointer"
                aria-label="Dismiss preview error"
              >
                ✕
              </button>
            </div>
          )}

          {/* TTS Provider Selector */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              TTS Provider Engine
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {TTS_PROVIDER_OPTIONS.map((prov) => {
                const isSelected = selectedTtsProvider === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => updateAiSettings({ selectedTtsProvider: prov.id })}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10"
                        : "border-[var(--border-color)] bg-black/15 hover:border-[var(--accent-color)]/40"
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">{prov.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                      {prov.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Voice Cards with Listen Preview */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Available Voices
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {VOICE_OPTIONS.map((voice) => {
                const isSelected = selectedVoice === voice.id;
                const isThisLoading = previewLoading && previewVoiceId === voice.id;
                const isThisPlaying = previewPlaying && previewVoiceId === voice.id;

                return (
                  <div
                    key={voice.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectVoice(voice)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectVoice(voice);
                      }
                    }}
                    className={`p-3.5 rounded-2xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10"
                        : "border-[var(--border-color)] bg-black/15 hover:border-[var(--accent-color)]/40"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Radio indicator */}
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? "border-[var(--accent-color)]"
                            : "border-[var(--text-muted)]/50"
                        }`}
                      >
                        {isSelected && (
                          <span className="w-2 h-2 rounded-full bg-[var(--accent-color)]" />
                        )}
                      </span>

                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                          {voice.label}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-semibold text-[var(--text-secondary)]">
                            {voice.style}
                          </span>
                          <span className="text-[10px] font-semibold text-cyan-400">
                            {voice.providerLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handlePreviewVoice(e, voice)}
                      disabled={isThisLoading}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                        isThisPlaying
                          ? "bg-red-500/20 border border-red-500/40 text-red-300"
                          : "border border-[var(--border-color)] bg-white/[0.05] text-[var(--text-primary)] hover:border-[var(--accent-color)]/50 hover:text-[var(--accent-color)]"
                      }`}
                    >
                      {isThisLoading ? (
                        <>
                          <svg className="animate-spin h-3.5 w-3.5 text-[var(--accent-color)]" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                          <span>Loading</span>
                        </>
                      ) : isThisPlaying ? (
                        <>
                          <span>■</span>
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <span>▶</span>
                          <span>Preview</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Account & Memory Link Card */}
        <section className="glass-card rounded-2xl p-5 sm:p-6 border border-[var(--border-color)] bg-[var(--bg-card)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <UserAvatar user={user} sizeClass="w-12 h-12 text-base" roundedClass="rounded-2xl" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">
                {user?.username || "Your Account"}
              </h2>
              <p className="text-xs text-[var(--text-muted)] truncate">
                Manage Google Account linking and what Rudra remembers about you.
              </p>
            </div>
          </div>

          <Link
            href="/profile"
            className="neo-btn min-h-[42px] px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-white flex items-center justify-center shrink-0"
          >
            Profile &amp; Memories →
          </Link>
        </section>
      </main>
    </div>
  );
}
