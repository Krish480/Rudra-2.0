"use client";

import { useRef, useEffect, useState, useCallback } from "react";
import { AlertTriangle, AudioWaveform, X } from "lucide-react";

/**
 * ChatInput — Pinned bottom composer aligned to the unified `max-w-3xl mx-auto w-full px-4` rail.
 */
export default function ChatInput({
  message,
  setMessage,
  sendMessage,
  loading,
  error,
  setError,
  warningNotice = null,
  onDismissWarning,
  onActivatePresence,
  showScrollBottom = false,
  onScrollToBottom,
}) {
  const textareaRef = useRef(null);
  const prevLoadingRef = useRef(loading);

  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState(null);
  const recognitionRef = useRef(null);

  const hasText = message.trim().length > 0;

  const handleSend = useCallback(async () => {
    if (!message.trim() || loading) return;
    if (setError) setError(null);
    await sendMessage();
  }, [message, loading, setError, sendMessage]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* already stopped */
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    if (isListening) return;

    const SpeechRecognition =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRecognition) {
      setMicError("Speech recognition is not supported in this browser.");
      return;
    }

    setMicError(null);

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setMessage((prev) => (prev ? prev + " " + transcript : transcript));
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "permission-denied") {
        setMicError("Microphone access denied. Please allow microphone permission.");
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        setMicError("Could not recognize speech. Please try again.");
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setMicError("Failed to start voice input. Please try again.");
    }
  }, [isListening, setMessage]);

  const toggleMicrophone = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, stopListening, startListening]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          /* noop */
        }
      }
    };
  }, []);

  /* Textarea auto-grow up to 5 rows (~130px) */
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    const scrollHeight = textarea.scrollHeight;
    textarea.style.height = `${Math.min(scrollHeight, 130)}px`;

    if (message && document.activeElement !== textarea) {
      textarea.focus();
    }
  }, [message]);

  /* Restore focus after AI responds */
  useEffect(() => {
    if (prevLoadingRef.current && !loading) {
      textareaRef.current?.focus();
    }
    prevLoadingRef.current = loading;
  }, [loading]);

  const handlePrimaryAction = useCallback(() => {
    if (hasText) {
      handleSend();
    } else {
      onActivatePresence?.();
    }
  }, [hasText, handleSend, onActivatePresence]);

  return (
    <div className="shrink-0 z-20 relative pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-[var(--bg-main)] via-[var(--bg-main)]/95 to-transparent select-none">
      <div className="max-w-3xl mx-auto w-full px-4 relative">
        {/* Floating Scroll to Bottom Pill positioned right above ChatInput dock */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={onScrollToBottom}
            aria-label="Scroll to bottom"
            className="absolute -top-11 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[var(--bg-sidebar)]/95 backdrop-blur-md border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-xs font-semibold text-[var(--text-primary)] shadow-lg flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Scroll to bottom</span>
            <svg className="w-3.5 h-3.5 text-[var(--accent-color)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
          </button>
        )}

        {warningNotice && (
          <div
            role="status"
            className="mb-2.5 px-3.5 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/12 text-amber-300 text-xs flex items-center justify-between gap-3 backdrop-blur-md"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" strokeWidth={1.75} />
              <span className="truncate">{warningNotice}</span>
            </div>
            {onDismissWarning && (
              <button
                type="button"
                onClick={onDismissWarning}
                className="text-amber-300/70 hover:text-amber-100 transition-colors cursor-pointer shrink-0"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="mb-2.5 p-3 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span>⚠️</span>
              <span className="truncate">{error}</span>
            </div>
            <button
              onClick={() => setError(null)}
              className="hover:text-white transition-colors cursor-pointer text-sm font-bold opacity-70 hover:opacity-100 bg-transparent border-none outline-none shrink-0"
              aria-label="Dismiss error"
            >
              ✕
            </button>
          </div>
        )}

        {micError && (
          <div className="mb-2.5 p-3 rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-400 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span>🎤</span>
              <span className="truncate">{micError}</span>
            </div>
            <button
              onClick={() => setMicError(null)}
              className="hover:text-white transition-colors cursor-pointer text-sm font-bold opacity-70 hover:opacity-100 bg-transparent border-none outline-none shrink-0"
              aria-label="Dismiss microphone error"
            >
              ✕
            </button>
          </div>
        )}

        {/* Floating Glassmorphic Pill Composer */}
        <div className="flex items-end gap-2 sm:gap-2.5 p-2 sm:p-2.5 rounded-2xl sm:rounded-3xl shadow-xl transition-colors duration-200 focus-within:border-[var(--accent-color)]/70 focus-within:shadow-[0_0_20px_var(--accent-glow)] bg-[var(--bg-input)] backdrop-blur-xl border border-[var(--border-color)]">
          <textarea
            ref={textareaRef}
            rows={1}
            className="flex-1 resize-none outline-none bg-transparent px-2.5 sm:px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] placeholder-gray-500 font-medium overflow-y-auto max-h-[130px] min-w-0 leading-snug"
            placeholder="Ask Rudra anything..."
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (error && setError) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={loading}
          />

          {/* Microphone Button */}
          <button
            type="button"
            onClick={toggleMicrophone}
            disabled={loading}
            aria-label={isListening ? "Stop recording" : "Start voice input"}
            className={`relative rounded-xl sm:rounded-2xl font-semibold transition-colors duration-200 flex items-center justify-center shrink-0 cursor-pointer min-w-[42px] min-h-[42px] ${
              loading
                ? "opacity-25 cursor-not-allowed"
                : isListening
                ? "bg-red-500/20 border border-red-500/50 text-red-400 ring-2 ring-red-400/40"
                : "bg-white/[0.04] border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.08]"
            }`}
          >
            {isListening ? (
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 10v2a7 7 0 01-14 0v-2" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 19v4M8 23h8" />
              </svg>
            )}
          </button>

          {/* Dynamic Primary Action: Presence Orb or Send */}
          <button
            type="button"
            onClick={handlePrimaryAction}
            disabled={loading}
            aria-label={hasText ? "Send message" : "Launch Rudra Presence (3D Voice Mode)"}
            title={hasText ? "Send message" : "Launch Rudra Presence (3D Voice Mode)"}
            className={`relative rounded-xl sm:rounded-2xl font-semibold transition-colors duration-200 flex items-center justify-center shrink-0 cursor-pointer min-w-[42px] min-h-[42px] ${
              loading
                ? "opacity-25 cursor-not-allowed bg-white/[0.03]"
                : hasText
                ? "bg-[var(--accent-color)] hover:shadow-[0_0_15px_var(--accent-glow)]"
                : "rudra-orb-btn"
            }`}
            style={hasText || loading ? { color: "#fff" } : undefined}
          >
            {loading ? (
              <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            ) : hasText ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            ) : (
              <AudioWaveform
                className="w-4 h-4 rudra-orb-icon text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.55)]"
                strokeWidth={1.75}
              />
            )}
          </button>
        </div>

        <div className="text-[10px] text-[var(--text-muted)] tracking-wider mt-1.5 text-center uppercase select-none opacity-50 font-semibold hidden sm:block">
          ⚡ Powered by Rudra 2.0 • Persistent memory active
        </div>
      </div>
    </div>
  );
}
