"use client";

import { useRef, useEffect, useState, useCallback } from "react";

/**
 * ChatInput — Composer with:
 *  1. Separate microphone button (Web Speech API for inline voice-to-text)
 *  2. Dynamic primary action:
 *     - Empty/whitespace → Rudra Presence button (opens immersive mode)
 *     - Text present      → conventional Send arrow
 */
export default function ChatInput({ message, setMessage, sendMessage, loading, error, setError, onActivatePresence }) {
    const textareaRef = useRef(null);
    const prevLoadingRef = useRef(loading);

    // Voice / microphone state (inline composer mic — separate from Presence Mode)
    const [isListening, setIsListening] = useState(false);
    const [micError, setMicError] = useState(null);
    const recognitionRef = useRef(null);

    const hasText = message.trim().length > 0;

    /* ── Handlers ──────────────────────────────────── */

    const handleSend = useCallback(async () => {
        if (!message.trim() || loading) return;
        if (setError) setError(null);
        await sendMessage();
    }, [message, loading, setError, sendMessage]);

    /* ── Speech Recognition (microphone) ──────────── */

    const stopListening = useCallback(() => {
        if (recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch { /* already stopped */ }
        }
        setIsListening(false);
    }, []);

    const startListening = useCallback(() => {
        // Guard: prevent duplicate sessions
        if (isListening) return;

        const SpeechRecognition = typeof window !== "undefined"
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
            } else if (event.error === "no-speech") {
                // Silent fail — user just didn't speak
            } else if (event.error !== "aborted") {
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

    // Cleanup recognition on unmount
    useEffect(() => {
        return () => {
            if (recognitionRef.current) {
                try { recognitionRef.current.abort(); } catch { /* noop */ }
            }
        };
    }, []);

    /* ── Textarea auto-grow ────────────────────────── */

    useEffect(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        textarea.style.height = "auto";
        const scrollHeight = textarea.scrollHeight;
        textarea.style.height = `${Math.min(scrollHeight, 160)}px`;

        if (message && document.activeElement !== textarea) {
            textarea.focus();
        }
    }, [message]);

    /* ── Restore focus after AI responds ───────────── */

    useEffect(() => {
        if (prevLoadingRef.current && !loading) {
            textareaRef.current?.focus();
        }
        prevLoadingRef.current = loading;
    }, [loading]);

    /* ── Primary action handler ────────────────────── */

    const handlePrimaryAction = useCallback(() => {
        if (hasText) {
            handleSend();
        } else {
            // Empty input → activate Rudra Presence Mode
            onActivatePresence?.();
        }
    }, [hasText, handleSend, onActivatePresence]);

    /* ── Render ────────────────────────────────────── */

    return (
        <div className="fixed bottom-0 left-0 right-0 z-20 px-4 sm:px-6 pt-4 pb-3 bg-gradient-to-t from-[var(--bg-main)] via-[var(--bg-main)]/95 to-transparent select-none">
            <div className="max-w-4xl mx-auto">
                {/* Error banner */}
                {error && (
                    <div className="mb-3 p-3 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 text-xs flex items-center justify-between gap-3 animate-fade-in select-none">
                        <div className="flex items-center gap-2">
                            <span>⚠️</span>
                            <span>{error}</span>
                        </div>
                        <button
                            onClick={() => setError(null)}
                            className="hover:text-white transition-colors cursor-pointer text-sm font-bold opacity-70 hover:opacity-100 bg-transparent border-none outline-none"
                        >
                            ✕
                        </button>
                    </div>
                )}

                {/* Mic error banner */}
                {micError && (
                    <div className="mb-3 p-3 rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-400 text-xs flex items-center justify-between gap-3 animate-fade-in select-none">
                        <div className="flex items-center gap-2">
                            <span>🎤</span>
                            <span>{micError}</span>
                        </div>
                        <button
                            onClick={() => setMicError(null)}
                            className="hover:text-white transition-colors cursor-pointer text-sm font-bold opacity-70 hover:opacity-100 bg-transparent border-none outline-none"
                        >
                            ✕
                        </button>
                    </div>
                )}

                {/* Composer container */}
                <div
                    className="flex items-end gap-2 sm:gap-3 p-3 sm:p-3.5 rounded-2xl shadow-xl transition-all duration-300 focus-within:border-[var(--accent-color)]/70 focus-within:shadow-[0_0_20px_var(--accent-glow)] bg-[var(--bg-input)] backdrop-blur-md border border-[var(--border-color)]"
                >
                    {/* Textarea */}
                    <textarea
                        ref={textareaRef}
                        rows={1}
                        className="flex-1 resize-none outline-none bg-transparent px-2 sm:px-3 py-2 text-sm text-[var(--text-primary)] placeholder-gray-500 font-medium overflow-y-auto max-h-40 min-w-0"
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

                    {/* ── Microphone Button ─────────────────── */}
                    <button
                        onClick={toggleMicrophone}
                        disabled={loading}
                        aria-label={isListening ? "Stop recording" : "Start voice input"}
                        className={`
                            relative p-2.5 sm:p-3 rounded-xl font-semibold transition-all duration-300
                            flex items-center justify-center shrink-0 cursor-pointer
                            min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px]
                            ${loading
                                ? "opacity-25 cursor-not-allowed"
                                : isListening
                                    ? "bg-red-500/20 border border-red-500/40 text-red-400 shadow-[0_0_12px_rgba(239,68,68,0.2)]"
                                    : "bg-white/[0.03] border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.06]"
                            }
                        `}
                    >
                        {isListening ? (
                            /* Stop / recording indicator */
                            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                                <rect x="6" y="6" width="12" height="12" rx="2" />
                            </svg>
                        ) : (
                            /* Microphone icon */
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 10v2a7 7 0 01-14 0v-2" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 19v4M8 23h8" />
                            </svg>
                        )}
                        {/* Recording pulse ring */}
                        {isListening && (
                            <span
                                className="absolute inset-0 rounded-xl border-2 border-red-400 animate-ping opacity-40 pointer-events-none"
                                aria-hidden="true"
                            />
                        )}
                    </button>

                    {/* ── Dynamic Primary Action Button ──────── */}
                    <button
                        onClick={handlePrimaryAction}
                        disabled={loading}
                        aria-label={hasText ? "Send message" : "Open Rudra Presence Mode"}
                        className={`
                            relative p-2.5 sm:p-3 rounded-xl font-semibold transition-all duration-300
                            flex items-center justify-center shrink-0 cursor-pointer
                            min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px]
                            ${loading
                                ? "opacity-25 cursor-not-allowed bg-white/[0.03]"
                                : hasText
                                    ? "bg-[var(--accent-color)] hover:shadow-[0_0_15px_var(--accent-glow)] hover:scale-[1.05] active:scale-[0.97]"
                                    : "rudra-orb-btn"
                            }
                        `}
                        style={hasText || loading ? { color: "#fff" } : undefined}
                    >
                        {loading ? (
                            /* Spinner while AI is responding */
                            <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                        ) : hasText ? (
                            /* Send arrow */
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                            </svg>
                        ) : (
                            /* Rudra Presence orb — lightbulb/intelligence icon */
                            <svg className="w-5 h-5 rudra-orb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                            </svg>
                        )}

                        {/* Rudra orb ambient glow (only in assistant state) */}
                        {!loading && !hasText && (
                            <span
                                className="absolute inset-0 rounded-xl rudra-orb-glow pointer-events-none"
                                aria-hidden="true"
                            />
                        )}
                    </button>
                </div>

                {/* Small helper text */}
                <div className="text-[10px] sm:text-xs text-[var(--text-muted)] tracking-wider mt-2 text-center uppercase select-none opacity-50 font-semibold">
                  ⚡ Powered by Rudra 2.0 • Dynamic persistent memory active
                </div>
            </div>
        </div>
    );
}
