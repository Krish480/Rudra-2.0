"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Mic, Square, X } from "lucide-react";
import PresenceScene from "./PresenceScene";
import { getAiSettings } from "@frontend/lib/aiSettings";
import "./presence.css";

/**
 * RudraPresence — Immersive AI assistant presence overlay.
 *
 * State machine:
 *   "idle"      -> Rudra is present, ready
 *   "listening" -> Microphone active, capturing speech
 *   "thinking"  -> Waiting for AI response
 *   "speaking"  -> Playing TTS audio
 *   "error"     -> Something failed, recoverable
 */

const STATES = {
  IDLE: "idle",
  LISTENING: "listening",
  THINKING: "thinking",
  SPEAKING: "speaking",
  ERROR: "error",
};

/** Maximum consecutive recognition restarts without a result before giving up. */
const MAX_RESTART_ATTEMPTS = 3;

const WHISPER_DOT_CLASS = {
  idle: "bg-[#fe7b2b]",
  listening: "bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]",
  thinking: "bg-[#a855f7] shadow-[0_0_8px_#a855f7]",
  speaking: "bg-[#fbbf24] shadow-[0_0_8px_#fbbf24]",
  error: "bg-[#ef4444] shadow-[0_0_8px_#ef4444]",
};

export default function RudraPresence({
  isOpen,
  onClose,
  sendPresenceMessage,
  isAiResponding,
  presenceReply,
  clearPresenceReply,
}) {
  const [state, setState] = useState(STATES.IDLE);
  const [errorText, setErrorText] = useState("");
  const [transcript, setTranscript] = useState("");

  const recognitionRef = useRef(null);
  const audioRef = useRef(null);
  const objectUrlRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const postSpeechTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const isMountedRef = useRef(true);
  const transcriptRef = useRef("");
  const hasErrorRef = useRef(false);
  const closeBtnRef = useRef(null);
  const sendPresenceMessageRef = useRef(sendPresenceMessage);
  const stateRef = useRef(state);
  const recognitionActiveRef = useRef(false);
  /** Tracks consecutive recognition sessions that ended without a result. */
  const restartCountRef = useRef(0);

  useEffect(() => {
    sendPresenceMessageRef.current = sendPresenceMessage;
  }, [sendPresenceMessage]);

  /**
   * Synchronous state transition — updates stateRef.current immediately
   * AND schedules the React state update so async speech/audio callbacks
   * always observe the latest state.
   */
  const transitionState = useCallback((nextState) => {
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  /* ── Cleanup helpers ───────────────────────────── */
  const cleanupAudio = useCallback(() => {
    if (postSpeechTimerRef.current) {
      clearTimeout(postSpeechTimerRef.current);
      postSpeechTimerRef.current = null;
    }
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = "";
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const cleanupRecognition = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        /* noop */
      }
      recognitionRef.current = null;
    }
    transcriptRef.current = "";
    recognitionActiveRef.current = false;
  }, []);

  /* ── Speech Recognition (STT) ──────────────────── */
  const startListening = useCallback(() => {
    if (
      stateRef.current === STATES.LISTENING ||
      stateRef.current === STATES.THINKING ||
      stateRef.current === STATES.SPEAKING
    ) {
      return;
    }
    if (recognitionActiveRef.current) {
      return;
    }
    if (recognitionRef.current) {
      recognitionRef.current.onstart = null;
      recognitionRef.current.onresult = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.onend = null;
      recognitionRef.current = null;
    }

    const SpeechRecognitionCtor =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRecognitionCtor) {
      transitionState(STATES.ERROR);
      setErrorText("Speech recognition is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onstart = () => {
      recognitionActiveRef.current = true;
    };

    recognition.onresult = (event) => {
      let finalTranscript = "";
      let interimTranscript = "";
      for (let i = 0; i < event.results.length; i++) {
        const segment = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) {
          finalTranscript += segment;
        } else {
          interimTranscript += segment;
        }
      }

      const combined = (
        finalTranscript + (interimTranscript ? ` ${interimTranscript}` : "")
      ).trim();

      if (combined) {
        setTranscript(combined);
        transcriptRef.current = combined;
      }

      if (finalTranscript.trim()) {
        restartCountRef.current = 0;
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech") {
        return;
      }

      hasErrorRef.current = true;

      if (event.error === "not-allowed" || event.error === "permission-denied") {
        transitionState(STATES.ERROR);
        setErrorText("Microphone permission denied — allow mic access to speak.");
      } else if (event.error === "audio-capture") {
        transitionState(STATES.ERROR);
        setErrorText("Microphone could not be accessed.");
      } else if (event.error === "network") {
        transitionState(STATES.ERROR);
        setErrorText("Speech recognition network error.");
      } else if (event.error === "service-not-allowed") {
        transitionState(STATES.ERROR);
        setErrorText("Speech recognition service blocked by browser.");
      } else if (event.error === "language-not-supported") {
        transitionState(STATES.ERROR);
        setErrorText("Speech language is not supported.");
      } else if (event.error !== "aborted") {
        transitionState(STATES.ERROR);
        setErrorText("Could not recognize speech — tap mic to retry.");
      }
    };

    recognition.onend = () => {
      recognitionActiveRef.current = false;
      if (!isMountedRef.current) return;

      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognitionRef.current = null;

      const textToProcess = (transcriptRef.current || "").trim();
      setTranscript("");
      transcriptRef.current = "";

      if (textToProcess && !hasErrorRef.current) {
        restartCountRef.current = 0;
        transitionState(STATES.THINKING);
        sendPresenceMessageRef.current(textToProcess);
      } else if (!hasErrorRef.current) {
        restartCountRef.current += 1;

        if (
          restartCountRef.current < MAX_RESTART_ATTEMPTS &&
          stateRef.current === STATES.LISTENING
        ) {
          transitionState(STATES.IDLE);
          restartTimerRef.current = setTimeout(() => {
            if (isMountedRef.current && stateRef.current === STATES.IDLE) {
              startListening();
            }
          }, 400);
        } else {
          transitionState(STATES.IDLE);
        }
      }
    };

    recognitionRef.current = recognition;

    try {
      hasErrorRef.current = false;
      recognition.start();
      transitionState(STATES.LISTENING);
      setErrorText("");
      setTranscript("");
      transcriptRef.current = "";
    } catch (err) {
      recognitionActiveRef.current = false;
      recognitionRef.current = null;
      if (err?.name !== "InvalidStateError") {
        transitionState(STATES.ERROR);
        setErrorText("Failed to start voice input.");
      }
    }
  }, [transitionState]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* noop */
      }
    }
  }, []);

  /* ── TTS Playback (reuses /api/voice) ─────────── */
  const speakResponse = useCallback(
    async (text) => {
      if (!text || text.length === 0) return;

      const ttsText = text.length > 1800 ? text.slice(0, 1800) + "..." : text;

      try {
        cleanupAudio();

        transitionState(STATES.SPEAKING);
        const controller = new AbortController();
        ttsAbortRef.current = controller;

        const { selectedTtsProvider, selectedVoice } = getAiSettings();

        const res = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: ttsText,
            provider: selectedTtsProvider,
            voiceId: selectedVoice,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          if (isMountedRef.current && stateRef.current === STATES.SPEAKING) {
            transitionState(STATES.IDLE);
          }
          return;
        }

        const contentType = res.headers.get("content-type") || "audio/mpeg";
        const audioBuffer = await res.arrayBuffer();
        if (
          controller.signal.aborted ||
          !isMountedRef.current ||
          stateRef.current !== STATES.SPEAKING
        ) {
          return;
        }

        const blob = new Blob([audioBuffer], { type: contentType });
        const url = URL.createObjectURL(blob);

        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
        }
        objectUrlRef.current = url;

        if (!audioRef.current) {
          audioRef.current = new Audio();
        }

        const audio = audioRef.current;
        audio.src = url;
        audio.onplaying = null;

        audio.onended = () => {
          audio.onended = null;
          audio.onerror = null;

          URL.revokeObjectURL(url);
          if (objectUrlRef.current === url) objectUrlRef.current = null;

          if (isMountedRef.current) {
            transitionState(STATES.IDLE);
            restartCountRef.current = 0;
            postSpeechTimerRef.current = setTimeout(() => {
              if (isMountedRef.current && stateRef.current === STATES.IDLE) {
                startListening();
              }
            }, 350);
          }
        };

        audio.onerror = () => {
          audio.onended = null;
          audio.onerror = null;
          if (isMountedRef.current) {
            transitionState(STATES.IDLE);
          }
          URL.revokeObjectURL(url);
          if (objectUrlRef.current === url) objectUrlRef.current = null;
        };

        import("@frontend/lib/presenceAudio").then((mod) => {
          if (!controller.signal.aborted && isMountedRef.current) {
            mod.presenceAudioAnalyzer.init(audio);
          }
        });

        await audio.play();
      } catch (err) {
        if (err?.name === "AbortError") return;
        if (isMountedRef.current && stateRef.current === STATES.SPEAKING) {
          transitionState(STATES.IDLE);
        }
      }
    },
    [cleanupAudio, startListening, transitionState]
  );

  const handleClose = useCallback(() => {
    cleanupAudio();
    cleanupRecognition();
    transitionState(STATES.IDLE);
    onClose();
  }, [cleanupAudio, cleanupRecognition, onClose, transitionState]);

  const handleMicClick = useCallback(() => {
    if (stateRef.current === STATES.THINKING) return;

    if (stateRef.current === STATES.LISTENING) {
      stopListening();
      return;
    }

    // Tap-to-interrupt while speaking -> immediately stop TTS and listen
    if (stateRef.current === STATES.SPEAKING) {
      cleanupAudio();
      transitionState(STATES.IDLE);
      restartCountRef.current = 0;
      setErrorText("");
      startListening();
      return;
    }

    setErrorText("");
    startListening();
  }, [cleanupAudio, startListening, stopListening, transitionState]);

  const handleStopSpeaking = useCallback(() => {
    cleanupAudio();
    if (isMountedRef.current) {
      transitionState(STATES.IDLE);
    }
  }, [cleanupAudio, transitionState]);

  /* ── Mount / Unmount ───────────────────────────── */
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cleanupAudio();
      cleanupRecognition();
      import("@frontend/lib/presenceAudio").then((mod) => {
        mod.presenceAudioAnalyzer.cleanup();
      });
    };
  }, [cleanupAudio, cleanupRecognition]);

  /* ── Opening Greeting & Cleanup on Close ───────── */
  useEffect(() => {
    if (isOpen) {
      transitionState(STATES.IDLE);
      setErrorText("");
      setTranscript("");
      restartCountRef.current = 0;

      requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });

      speakResponse("Hello, this is Rudra. How may I help you?");
    } else {
      cleanupAudio();
      cleanupRecognition();
    }
  }, [isOpen, cleanupAudio, cleanupRecognition, speakResponse, transitionState]);

  /* ── Escape key handler ────────────────────────── */
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  /* ── React to AI responding state from parent ──── */
  useEffect(() => {
    if (!isOpen) return;
    if (isAiResponding && stateRef.current !== STATES.THINKING) {
      transitionState(STATES.THINKING);
    }
  }, [isAiResponding, isOpen, transitionState]);

  /* ── React to presenceReply from parent ─────────── */
  useEffect(() => {
    if (!isOpen || !presenceReply) return;

    transitionState(STATES.IDLE);
    speakResponse(presenceReply);
    clearPresenceReply?.();
  }, [presenceReply, isOpen, clearPresenceReply, speakResponse, transitionState]);

  if (!isOpen) return null;

  const isListening = state === STATES.LISTENING;
  const isThinking = state === STATES.THINKING;
  const isSpeaking = state === STATES.SPEAKING;
  const isError = state === STATES.ERROR;

  const whisperStatus =
    state === STATES.LISTENING
      ? "Listening..."
      : state === STATES.THINKING
      ? "Thinking..."
      : state === STATES.SPEAKING
      ? "Speaking — tap mic to interrupt"
      : state === STATES.ERROR
      ? errorText || "Speech error — tap mic to retry"
      : "Ready";

  return (
    <div
      className="fixed inset-0 z-[100] presence-overlay rudra-presence-backdrop overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Rudra Presence Mode"
    >
      {/* 3D Visual Engine Layer */}
      <PresenceScene state={state} />

      {/* DOM UI Layer (Minimal Pure-Presence HUD) */}
      <div className="relative z-10 w-full h-full flex flex-col pointer-events-none">
        {/* Close Button */}
        <button
          ref={closeBtnRef}
          type="button"
          onClick={handleClose}
          aria-label="Close Rudra Presence Mode"
          className="absolute top-4 right-4 sm:top-6 sm:right-6 w-10 h-10 rounded-full flex items-center justify-center bg-white/[0.06] border border-white/[0.1] text-white/60 hover:text-white hover:bg-white/[0.12] hover:border-white/25 transition-all duration-200 cursor-pointer backdrop-blur-sm pointer-events-auto"
        >
          <X className="w-5 h-5" strokeWidth={1.75} />
        </button>

        {/* Bottom HUD Controls */}
        <div className="mt-auto mb-12 sm:mb-16 px-4 flex flex-col items-center gap-3.5 select-none w-full pointer-events-auto">
          {/* Live User Transcript (Listening only) */}
          {isListening && transcript && (
            <p
              aria-live="polite"
              className="max-w-md w-full text-center text-sm text-white/75 truncate"
            >
              {transcript}
            </p>
          )}

          {/* Minimal Whisper Status Pill */}
          <div
            role={isError ? "alert" : "status"}
            aria-live="polite"
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.08] backdrop-blur-md text-xs tracking-wide ${
              isError ? "text-red-300/90 border-red-500/25" : "text-white/60"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-300 ${
                WHISPER_DOT_CLASS[state] || WHISPER_DOT_CLASS.idle
              }`}
            />
            <span className="truncate max-w-[260px] sm:max-w-md">{whisperStatus}</span>
          </div>

          {/* Primary Interaction Controls */}
          <div className="flex items-center gap-3.5 mt-1">
            <button
              type="button"
              onClick={handleMicClick}
              disabled={isThinking}
              aria-label={
                isListening
                  ? "Stop listening"
                  : isSpeaking
                  ? "Interrupt and speak"
                  : "Start listening"
              }
              title={
                isListening
                  ? "Stop listening"
                  : isSpeaking
                  ? "Tap to interrupt"
                  : "Tap to speak"
              }
              className={`
                relative w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center
                transition-all duration-200 cursor-pointer border backdrop-blur-md
                ${
                  isThinking
                    ? "opacity-35 cursor-not-allowed border-white/[0.06] bg-white/[0.04] text-white/50"
                    : isListening
                    ? "bg-cyan-500/15 border-cyan-400/45 text-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.22)]"
                    : isSpeaking
                    ? "bg-amber-400/15 border-amber-400/40 text-amber-300 hover:bg-amber-400/25"
                    : "bg-white/[0.06] border-white/[0.12] text-white/75 hover:text-white hover:bg-white/[0.1] hover:border-white/25"
                }
              `}
            >
              {isListening ? (
                <Square className="w-5 h-5 fill-current" strokeWidth={1.75} />
              ) : (
                <Mic className="w-5 h-5" strokeWidth={1.75} />
              )}
              {isListening && (
                <span
                  className="absolute inset-0 rounded-full border-2 border-cyan-400 animate-ping opacity-30 pointer-events-none"
                  aria-hidden="true"
                />
              )}
            </button>

            {isSpeaking && (
              <button
                type="button"
                onClick={handleStopSpeaking}
                aria-label="Stop speaking"
                title="Stop speaking"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center bg-white/[0.06] border border-white/[0.12] text-white/70 hover:text-white hover:bg-white/[0.12] transition-all duration-200 cursor-pointer backdrop-blur-md"
              >
                <Square className="w-4 h-4 fill-current" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
