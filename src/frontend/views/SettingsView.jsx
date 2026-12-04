"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  AudioLines,
  Check,
  ChevronRight,
  Cpu,
  Globe,
  Loader2,
  Palette,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  User,
} from "lucide-react";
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

const PREVIEW_SAMPLE_TEXT_INDIAN =
  "Namaste! Main Rudra hoon, aapka personal AI assistant. Bataiye aaj hum kya build karne wale hain?";
const PREVIEW_SAMPLE_TEXT_ENGLISH =
  "Hello! I am Rudra, your personal AI assistant. How can we build together today?";

const VOICE_REGION_TABS = [
  { id: "all", label: "All Voices" },
  { id: "indian", label: "Indian Voices" },
  { id: "american", label: "American & Global" },
];

const SPRING_TRANSITION = { type: "spring", stiffness: 420, damping: 32 };

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getModelHealthBadge(model, providerStatus) {
  if (!providerStatus) {
    return model.webSearch
      ? { label: "Live Web Search", tone: "emerald" }
      : { label: "Checking...", tone: "muted" };
  }

  if (model.providerId === "gemini") {
    const g = providerStatus.gemini;
    if (!g?.configured || g.status === "not_configured") {
      return { label: "API Key Missing", tone: "amber" };
    }
    if (g.status === "invalid_key") {
      return { label: "Invalid Key", tone: "red" };
    }
    if (g.status === "quota_exceeded") {
      return { label: "Quota Exceeded", tone: "red" };
    }
    if (g.status === "ok") {
      const resolvedName =
        model.id.includes("pro") ? g.activeProModel : g.activeFlashModel;
      return {
        label: resolvedName ? `Live Web Search • ${resolvedName}` : "Live Web Search",
        tone: "emerald",
      };
    }
    return { label: "Unreachable", tone: "amber" };
  }

  const or = providerStatus.openrouter;
  if (!or?.configured || or.status === "not_configured") {
    return { label: "API Key Missing", tone: "amber" };
  }
  if (or.status === "quota_exceeded") {
    return { label: "Quota Exceeded", tone: "red" };
  }
  if (or.status === "invalid_key") {
    return { label: "Invalid Key", tone: "red" };
  }
  if (or.status === "ok") {
    return { label: "Ready", tone: "emerald" };
  }
  return { label: "Unreachable", tone: "amber" };
}

const BADGE_TONE_CLASSES = {
  emerald: "bg-emerald-500/12 border-emerald-500/25 text-emerald-400",
  amber: "bg-amber-500/12 border-amber-500/25 text-amber-300",
  red: "bg-red-500/12 border-red-500/30 text-red-400",
  muted: "bg-white/[0.05] border-[var(--border-color)] text-[var(--text-muted)]",
};

export default function SettingsView() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { selectedModel, selectedTtsProvider, selectedVoice } = useAiSettings();

  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Live provider health & quota state
  const [providerStatus, setProviderStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);

  // Voice region filter & preview state
  const [voiceRegion, setVoiceRegion] = useState("all");
  const [previewVoiceId, setPreviewVoiceId] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewNotice, setPreviewNotice] = useState("");
  const [previewProgress, setPreviewProgress] = useState(0);
  const [previewDurationLabel, setPreviewDurationLabel] = useState("");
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
      audioRef.current.ontimeupdate = null;
      audioRef.current.onloadedmetadata = null;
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
      setPreviewProgress(0);
      setPreviewDurationLabel("");
    }
  }, []);

  const fetchProviderStatus = useCallback(async (forceRefresh = false) => {
    try {
      setStatusLoading(true);
      const res = await fetch(
        forceRefresh ? "/api/providers/status?refresh=1" : "/api/providers/status"
      );
      if (res.ok) {
        const data = await res.json();
        if (isMountedRef.current) setProviderStatus(data);
      }
    } catch {
      /* keep non-blocking */
    } finally {
      if (isMountedRef.current) setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    const checkAuth = async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          const data = await res.json();
          if (isMountedRef.current) {
            setUser(data);
            fetchProviderStatus(false);
          }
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
  }, [router, stopPreview, fetchProviderStatus]);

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
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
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

  const { allVoices, indianVoices, americanVoices } = useMemo(() => {
    const statusLoaded = Boolean(providerStatus);
    const customVoices = providerStatus?.elevenlabs?.customVoices || [];
    const configuredPresets = providerStatus?.elevenlabs?.configuredPresets || {};
    const consumedCustomIds = new Set();

    const mergedStatic = VOICE_OPTIONS.map((voice) => {
      if (voice.region === "indian") {
        const tokens = voice.matchTokens || [voice.presetKey];
        const matchedCustom = customVoices.find((cv) =>
          tokens.some((tok) => String(cv.name || cv.label || "").toLowerCase().includes(tok))
        );
        if (matchedCustom) {
          consumedCustomIds.add(matchedCustom.id);
        }
        const isConfigured = !statusLoaded
          ? true
          : Boolean(configuredPresets[voice.id] || matchedCustom);
        return {
          ...voice,
          isConfigured,
          syncedFromMyVoices: Boolean(matchedCustom),
        };
      }
      return { ...voice, isConfigured: true };
    });

    const staticIdSet = new Set(VOICE_OPTIONS.map((v) => v.id));
    const extraCustom = customVoices
      .filter((cv) => cv?.id && !consumedCustomIds.has(cv.id) && !staticIdSet.has(cv.id))
      .map((cv) => ({
        ...cv,
        isConfigured: true,
        isCustom: true,
      }));

    const combined = [...mergedStatic, ...extraCustom];
    return {
      allVoices: combined,
      indianVoices: combined.filter((v) => v.region === "indian"),
      americanVoices: combined.filter((v) => v.region !== "indian"),
    };
  }, [providerStatus]);

  const handleSelectVoice = (voice) => {
    updateAiSettings({
      selectedVoice: voice.id,
      selectedTtsProvider: voice.id === "default" ? "auto" : voice.provider,
    });
  };

  const handleSelectProvider = (providerId) => {
    const currentVoiceMeta = allVoices.find((v) => v.id === selectedVoice);

    if (providerId === "kokoro" && currentVoiceMeta?.provider !== "kokoro") {
      updateAiSettings({
        selectedTtsProvider: "kokoro",
        selectedVoice: "af_heart",
      });
      return;
    }

    if (providerId === "elevenlabs" && currentVoiceMeta?.provider === "kokoro") {
      updateAiSettings({
        selectedTtsProvider: "elevenlabs",
        selectedVoice: "default",
      });
      return;
    }

    updateAiSettings({ selectedTtsProvider: providerId });
  };

  const handlePreviewVoice = async (e, voice) => {
    e.stopPropagation();

    if (voice.isConfigured === false) {
      setPreviewError(
        `${voice.label} is not configured yet. Add ${voice.envVar} to .env.local or add it to ElevenLabs My Voices.`
      );
      return;
    }

    if (previewVoiceId === voice.id && (previewPlaying || previewLoading)) {
      stopPreview();
      return;
    }

    stopPreview();
    setPreviewError("");
    setPreviewNotice("");
    setPreviewVoiceId(voice.id);
    setPreviewLoading(true);
    setPreviewProgress(0);
    setPreviewDurationLabel("");

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const previewProvider = voice.id === "default" ? selectedTtsProvider : voice.provider;
      const sampleText =
        voice.region === "indian"
          ? PREVIEW_SAMPLE_TEXT_INDIAN
          : PREVIEW_SAMPLE_TEXT_ENGLISH;

      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sampleText,
          provider: previewProvider,
          voiceId: voice.id,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || "Failed to generate voice preview.");
      }

      const fallbackNotice = res.headers.get("x-tts-fallback-notice");
      if (fallbackNotice && isMountedRef.current) {
        setPreviewNotice(fallbackNotice);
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
      audio.onloadedmetadata = () => {
        if (!isMountedRef.current) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setPreviewDurationLabel(`0:00 / ${formatDuration(audio.duration)}`);
        }
      };
      audio.ontimeupdate = () => {
        if (!isMountedRef.current) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setPreviewProgress(audio.currentTime / audio.duration);
          setPreviewDurationLabel(
            `${formatDuration(audio.currentTime)} / ${formatDuration(audio.duration)}`
          );
        }
      };
      audio.onended = () => {
        if (!isMountedRef.current) return;
        stopPreview();
      };
      audio.onerror = () => {
        if (!isMountedRef.current) return;
        setPreviewError("Audio playback failed for this voice preview.");
        stopPreview();
      };

      await audio.play();
      if (isMountedRef.current) {
        setPreviewLoading(false);
        setPreviewPlaying(true);
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      if (isMountedRef.current) {
        setPreviewError(err?.message || "Could not preview this voice.");
        setPreviewLoading(false);
        setPreviewPlaying(false);
        setPreviewVoiceId(null);
      }
    }
  };

  const activeStageVoice =
    allVoices.find((v) => v.id === (previewVoiceId || selectedVoice)) || allVoices[0] || VOICE_OPTIONS[0];
  const activeStageProvider =
    TTS_PROVIDER_OPTIONS.find((p) => p.id === selectedTtsProvider) || TTS_PROVIDER_OPTIONS[0];

  const activeModelOption =
    AI_MODEL_OPTIONS.find((m) => m.id === selectedModel) || AI_MODEL_OPTIONS[0];

  const renderVoiceCard = (voice) => {
    const isSelected = selectedVoice === voice.id;
    const isThisPreview = previewVoiceId === voice.id;
    const isThisPlaying = isThisPreview && previewPlaying;
    const isThisLoading = isThisPreview && previewLoading;
    const isUnconfigured = voice.isConfigured === false;

    return (
      <motion.div
        key={voice.id}
        whileHover={{ y: isUnconfigured ? 0 : -2 }}
        transition={SPRING_TRANSITION}
        className={`rounded-xl p-4 border transition-colors flex flex-col justify-between gap-3.5 ${
          isSelected
            ? "border-[var(--accent-color)] bg-[var(--accent-color)]/[0.06]"
            : isUnconfigured
            ? "border-[var(--border-color)] bg-[var(--bg-card)]/25 opacity-80"
            : "border-[var(--border-color)] bg-[var(--bg-card)]/40 hover:border-white/20"
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-[var(--text-primary)] truncate">
                {voice.label}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                {voice.tone} · {voice.language || voice.accent}
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-medium border shrink-0 ${
                voice.provider === "elevenlabs"
                  ? "bg-orange-500/10 border-orange-500/25 text-orange-400"
                  : "bg-cyan-500/10 border-cyan-500/25 text-cyan-300"
              }`}
            >
              {voice.engineLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-[var(--border-color)] text-[10px] font-medium text-[var(--text-secondary)]">
              {voice.accent}
            </span>
            {voice.isCustom && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-medium text-emerald-400">
                My Voices
              </span>
            )}
            {voice.syncedFromMyVoices && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-medium text-emerald-400">
                Synced
              </span>
            )}
            {isUnconfigured && (
              <span
                title={voice.envVar ? `Add ${voice.envVar} in .env.local or ElevenLabs My Voices` : ""}
                className="px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-500/25 text-[10px] font-medium text-amber-300"
              >
                Add Voice ID in .env.local
              </span>
            )}
          </div>

          <p className="text-xs text-[var(--text-muted)] mt-2.5 leading-relaxed">
            {voice.description}
          </p>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-color)]">
          <motion.button
            type="button"
            whileTap={{ scale: isUnconfigured ? 1 : 0.96 }}
            disabled={isUnconfigured}
            title={
              isUnconfigured
                ? `Add ${voice.envVar} in .env.local or add ${voice.label} to ElevenLabs My Voices`
                : voice.region === "indian"
                ? "Preview Hindi / Hinglish sample"
                : "Preview English sample"
            }
            onClick={(e) => handlePreviewVoice(e, voice)}
            className={`flex-1 min-h-[36px] px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              isUnconfigured
                ? "border-[var(--border-color)] bg-white/[0.02] text-[var(--text-muted)] opacity-50 cursor-not-allowed"
                : isThisPlaying || isThisLoading
                ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300 cursor-pointer"
                : "border-[var(--border-color)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-white/25 cursor-pointer"
            }`}
          >
            {isThisLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                <span>Loading...</span>
              </>
            ) : isThisPlaying ? (
              <>
                <span className="inline-flex items-end gap-0.5 h-3 mr-0.5" aria-hidden="true">
                  <motion.span
                    animate={{ height: ["35%", "100%", "45%"] }}
                    transition={{ repeat: Infinity, duration: 0.6 }}
                    className="w-0.5 rounded-full bg-cyan-300"
                  />
                  <motion.span
                    animate={{ height: ["80%", "30%", "95%"] }}
                    transition={{ repeat: Infinity, duration: 0.5 }}
                    className="w-0.5 rounded-full bg-cyan-300"
                  />
                  <motion.span
                    animate={{ height: ["40%", "90%", "35%"] }}
                    transition={{ repeat: Infinity, duration: 0.7 }}
                    className="w-0.5 rounded-full bg-cyan-300"
                  />
                </span>
                <Square className="w-2.5 h-2.5 fill-current" strokeWidth={1.75} />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Preview</span>
              </>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: isUnconfigured && !isSelected ? 1 : 0.96 }}
            disabled={isUnconfigured && !isSelected}
            onClick={() => handleSelectVoice(voice)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              isSelected
                ? "bg-[var(--accent-color)] text-white shadow-sm cursor-pointer"
                : isUnconfigured
                ? "border border-[var(--border-color)] text-[var(--text-muted)] opacity-45 cursor-not-allowed"
                : "border border-[var(--border-color)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.04] cursor-pointer"
            }`}
          >
            {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
            <span>{isSelected ? "Active" : "Use voice"}</span>
          </motion.button>
        </div>
      </motion.div>
    );
  };

  if (!authChecked) {
    return (
      <div className="futuristic-bg min-h-[100dvh] w-full flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-7 h-7 text-[var(--accent-color)] animate-spin" strokeWidth={1.75} />
          <p className="text-xs text-[var(--text-muted)] font-medium">Loading studio settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="futuristic-bg relative min-h-[100dvh] w-full overflow-y-auto pb-20">
      {/* Subtle top ambient spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,rgba(254,123,43,0.10),transparent_70%)]"
      />

      {/* Sticky Top Header */}
      <header className="fixed w-full top-0 z-30 h-14 px-4 sm:px-6 border-b border-[var(--border-color)] backdrop-blur-xl bg-[var(--bg-header)]">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)]/70 border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Back to chat</span>
            </Link>

            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span>Workspace</span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" strokeWidth={1.75} />
              <span className="font-medium text-[var(--text-primary)]">Settings</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/profile"
              className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl bg-[var(--bg-card)]/70 border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              {user ? (
                <UserAvatar user={user} sizeClass="w-6 h-6 text-[10px]" roundedClass="rounded-full" />
              ) : (
                <User className="w-4 h-4" strokeWidth={1.75} />
              )}
              <span>Profile & Memory</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-22 space-y-8">
        {/* Page Title & Quick Summary */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_TRANSITION}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-color)] pb-6"
        >
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-color)] mb-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Rudra Studio Preferences</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
              Settings & Voice Studio
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Customize your workspace appearance, reasoning model routing, and neural voice synthesis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)]/80 border border-[var(--border-color)] text-[var(--text-secondary)]">
              Model: <span className="font-medium text-[var(--text-primary)]">{activeModelOption.label}</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)]/80 border border-[var(--border-color)] text-[var(--text-secondary)]">
              Voice: <span className="font-medium text-[var(--text-primary)]">{activeStageVoice.label}</span>
            </div>
          </div>
        </motion.div>

        {/* Top Row: Appearance & Intelligence Routing */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Appearance Section */}
          <section className="lg:col-span-5 rounded-2xl p-5 sm:p-6 bg-[var(--bg-surface)]/80 backdrop-blur-xl border border-[var(--border-color)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[var(--accent-color)]" strokeWidth={1.75} />
                  <span>Appearance</span>
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Instant theme switch across chat, presence orb, and studio.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Obsidian Dark Preview Card */}
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={SPRING_TRANSITION}
                onClick={() => setTheme("dark")}
                className={`relative text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  theme === "dark"
                    ? "border-[var(--accent-color)] bg-[var(--accent-color)]/[0.06]"
                    : "border-[var(--border-color)] bg-[var(--bg-card)]/40 hover:border-white/20"
                }`}
              >
                {/* Mini App UI Preview */}
                <div className="h-20 rounded-lg bg-[#090B10] border border-white/10 overflow-hidden flex mb-2.5">
                  <div className="w-7 bg-[#0E1118] border-r border-white/[0.06] p-1.5 space-y-1.5">
                    <div className="w-2 h-2 rounded-full bg-[#FE7B2B]" />
                    <div className="h-1 w-full rounded bg-white/15" />
                    <div className="h-1 w-3/4 rounded bg-white/10" />
                  </div>
                  <div className="flex-1 p-2 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="h-2 w-2/3 rounded bg-white/10 ml-auto" />
                      <div className="h-2 w-4/5 rounded bg-[#1A1F2C] border border-white/[0.06]" />
                    </div>
                    <div className="h-2.5 w-full rounded bg-[#141822] border border-white/[0.08]" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[var(--text-primary)]">Obsidian Dark</span>
                  {theme === "dark" && (
                    <motion.span
                      layoutId="activeThemeBadge"
                      transition={SPRING_TRANSITION}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--accent-color)]/15 text-[10px] font-medium text-[var(--accent-color)]"
                    >
                      <Check className="w-2.5 h-2.5" strokeWidth={2.25} />
                      Active
                    </motion.span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Deep contrast studio</p>
              </motion.button>

              {/* Daylight Glass Preview Card */}
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={SPRING_TRANSITION}
                onClick={() => setTheme("light")}
                className={`relative text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  theme === "light"
                    ? "border-[var(--accent-color)] bg-[var(--accent-color)]/[0.06]"
                    : "border-[var(--border-color)] bg-[var(--bg-card)]/40 hover:border-white/20"
                }`}
              >
                {/* Mini App UI Preview */}
                <div className="h-20 rounded-lg bg-[#F8FAFC] border border-slate-200 overflow-hidden flex mb-2.5">
                  <div className="w-7 bg-[#F1F5F9] border-r border-slate-200 p-1.5 space-y-1.5">
                    <div className="w-2 h-2 rounded-full bg-[#E35D10]" />
                    <div className="h-1 w-full rounded bg-slate-300" />
                    <div className="h-1 w-3/4 rounded bg-slate-200" />
                  </div>
                  <div className="flex-1 p-2 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="h-2 w-2/3 rounded bg-[#E35D10]/20 ml-auto" />
                      <div className="h-2 w-4/5 rounded bg-white border border-slate-200" />
                    </div>
                    <div className="h-2.5 w-full rounded bg-white border border-slate-200" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[var(--text-primary)]">Daylight Glass</span>
                  {theme === "light" && (
                    <motion.span
                      layoutId="activeThemeBadge"
                      transition={SPRING_TRANSITION}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--accent-color)]/15 text-[10px] font-medium text-[var(--accent-color)]"
                    >
                      <Check className="w-2.5 h-2.5" strokeWidth={2.25} />
                      Active
                    </motion.span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Clean crisp daylight</p>
              </motion.button>
            </div>
          </section>

          {/* Intelligence & Model Routing Section */}
          <section className="lg:col-span-7 rounded-2xl p-5 sm:p-6 bg-[var(--bg-surface)]/80 backdrop-blur-xl border border-[var(--border-color)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[var(--accent-color)]" strokeWidth={1.75} />
                  <span>Intelligence & Model Routing</span>
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Choose Gemini for live Google Search grounding or OpenRouter free models with auto-fallback.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => fetchProviderStatus(true)}
                  disabled={statusLoading}
                  title="Refresh live provider status & quotas"
                  aria-label="Refresh provider status"
                  className="p-1.5 rounded-lg bg-white/[0.04] border border-[var(--border-color)] hover:border-white/25 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? "animate-spin" : ""}`} strokeWidth={1.75} />
                </button>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.04] border border-[var(--border-color)] text-[11px] font-medium text-[var(--text-muted)]">
                  <Sparkles className="w-3 h-3 text-[var(--accent-color)]" strokeWidth={1.75} />
                  <span>SSE Stream</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {AI_MODEL_OPTIONS.map((model) => {
                const isSelected = selectedModel === model.id;
                const health = getModelHealthBadge(model, providerStatus);
                return (
                  <motion.button
                    key={model.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.99 }}
                    transition={SPRING_TRANSITION}
                    onClick={() => updateAiSettings({ selectedModel: model.id })}
                    className={`relative text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? "border-[var(--accent-color)] bg-[var(--accent-color)]/[0.06]"
                        : "border-[var(--border-color)] bg-[var(--bg-card)]/40 hover:border-white/20"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[var(--text-primary)]">
                          {model.label}
                        </span>
                        {isSelected ? (
                          <motion.span
                            layoutId="activeModelIndicator"
                            transition={SPRING_TRANSITION}
                            className="w-5 h-5 rounded-full bg-[var(--accent-color)] text-white flex items-center justify-center shrink-0"
                          >
                            <Check className="w-3 h-3" strokeWidth={2.25} />
                          </motion.span>
                        ) : (
                          <span className="w-5 h-5 rounded-full border border-[var(--border-color)] shrink-0" />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                            BADGE_TONE_CLASSES[health.tone]
                          }`}
                        >
                          {model.webSearch && health.tone === "emerald" && (
                            <Globe className="w-3 h-3" strokeWidth={1.75} />
                          )}
                          <span>{health.label}</span>
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">{model.provider}</span>
                      </div>

                      <p className="text-xs text-[var(--text-muted)] mt-2 leading-relaxed">
                        {model.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)] text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>{model.latency}</span>
                      <span>{model.contextWindow}</span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Full-Width Voice & Synthesis Studio */}
        <section className="rounded-2xl p-5 sm:p-6 bg-[var(--bg-surface)]/80 backdrop-blur-xl border border-[var(--border-color)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
                <AudioLines className="w-4 h-4 text-[var(--accent-color)]" strokeWidth={1.75} />
                <span>Voice & Synthesis Studio</span>
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Audition neural voice presets live on the spectrum stage before selecting one.
              </p>
            </div>

            {/* TTS Engine Segmented Control */}
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-[var(--bg-card)]/70 border border-[var(--border-color)] gap-1">
              {TTS_PROVIDER_OPTIONS.map((prov) => {
                const isSelected = selectedTtsProvider === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => handleSelectProvider(prov.id)}
                    className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="activeProviderPill"
                        transition={SPRING_TRANSITION}
                        className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{prov.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Voice Quota & Engine Health Row */}
          {providerStatus && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* ElevenLabs Quota Card */}
              <div className="p-3.5 rounded-xl bg-[var(--bg-card)]/45 border border-[var(--border-color)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    ElevenLabs Neural Quota
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                    {providerStatus.elevenlabs?.characterLimit > 0
                      ? `${Number(providerStatus.elevenlabs.remainingCharacters ?? 0).toLocaleString()} / ${Number(
                          providerStatus.elevenlabs.characterLimit
                        ).toLocaleString()} chars left`
                      : providerStatus.elevenlabs?.status === "invalid_key"
                      ? "Check ELEVENLABS_API_KEY in .env.local"
                      : providerStatus.elevenlabs?.status === "not_configured"
                      ? "API key not configured"
                      : providerStatus.elevenlabs?.detail || "Status check pending"}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium shrink-0 ${
                    providerStatus.elevenlabs?.status === "quota_exceeded" ||
                    (providerStatus.elevenlabs?.characterLimit > 0 &&
                      providerStatus.elevenlabs?.remainingCharacters <= 0) ||
                    providerStatus.elevenlabs?.status === "invalid_key"
                      ? BADGE_TONE_CLASSES.red
                      : providerStatus.elevenlabs?.status === "ok"
                      ? BADGE_TONE_CLASSES.emerald
                      : BADGE_TONE_CLASSES.amber
                  }`}
                >
                  {providerStatus.elevenlabs?.status === "quota_exceeded" ||
                  (providerStatus.elevenlabs?.characterLimit > 0 &&
                    providerStatus.elevenlabs?.remainingCharacters <= 0)
                    ? "Quota Exceeded"
                    : providerStatus.elevenlabs?.status === "invalid_key"
                    ? "Invalid Key"
                    : providerStatus.elevenlabs?.status === "ok"
                    ? "Ready"
                    : providerStatus.elevenlabs?.status === "not_configured"
                    ? "API Key Missing"
                    : "Unreachable"}
                </span>
              </div>

              {/* Kokoro ONNX Health Card */}
              <div className="p-3.5 rounded-xl bg-[var(--bg-card)]/45 border border-[var(--border-color)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Kokoro Local ONNX
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                    {providerStatus.kokoro?.detail || "Local neural TTS runtime"}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium shrink-0 ${
                    providerStatus.kokoro?.status === "ok"
                      ? BADGE_TONE_CLASSES.emerald
                      : BADGE_TONE_CLASSES.red
                  }`}
                >
                  {providerStatus.kokoro?.status === "ok" ? "Ready" : "Missing Dependency"}
                </span>
              </div>
            </div>
          )}

          {/* Live 60fps Canvas Visualizer Stage */}
          <VoicePreviewVisualizer
            voiceName={activeStageVoice.label}
            providerLabel={
              previewVoiceId
                ? activeStageVoice.engineLabel
                : activeStageProvider.engineLabel
            }
            isPlaying={previewPlaying}
            isLoading={previewLoading}
            analyserNode={analyserNode}
            progress={previewProgress}
            durationLabel={previewDurationLabel}
            onStop={stopPreview}
          />

          <AnimatePresence>
            {previewNotice && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                role="status"
                className="p-3 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-300 text-xs font-medium flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" strokeWidth={1.75} />
                <span>{previewNotice}</span>
              </motion.div>
            )}
            {previewError && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                role="alert"
                className="p-3 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs font-medium flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{previewError}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Voice Region Filter Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-[var(--bg-card)]/70 border border-[var(--border-color)] gap-1">
              {VOICE_REGION_TABS.map((tab) => {
                const isSelected = voiceRegion === tab.id;
                const count =
                  tab.id === "all"
                    ? allVoices.length
                    : tab.id === "indian"
                    ? indianVoices.length
                    : americanVoices.length;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setVoiceRegion(tab.id)}
                    className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      isSelected
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="voiceRegionTab"
                        transition={SPRING_TRANSITION}
                        className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                    <span className="relative z-10 text-[10px] text-[var(--text-muted)] tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {providerStatus?.elevenlabs?.customVoices?.length > 0 && (
              <span className="text-[11px] text-emerald-400 font-medium tabular-nums">
                {providerStatus.elevenlabs.customVoices.length} synced from ElevenLabs My Voices
              </span>
            )}
          </div>

          {/* Categorized Voice Grids */}
          {(voiceRegion === "all" || voiceRegion === "indian") && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Indian Voices
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-orange-500/10 border border-orange-500/20 text-[11px] font-medium text-orange-400">
                    Hindi / Indian English
                  </span>
                </div>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {indianVoices.length} presets
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {indianVoices.map(renderVoiceCard)}
              </div>
            </div>
          )}

          {(voiceRegion === "all" || voiceRegion === "american") && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    American & Global Voices
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-[var(--border-color)] text-[11px] font-medium text-[var(--text-secondary)]">
                    Studio & Kokoro ONNX
                  </span>
                </div>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {americanVoices.length} voices
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {americanVoices.map(renderVoiceCard)}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
