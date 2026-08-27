import { useState, useEffect, useCallback, useRef } from "react";
import PresenceScene from "./PresenceScene";
import "./presence.css";

/**
 * RudraPresence — Immersive AI assistant presence overlay.
 *
 * State machine:
 *   "idle"      → Rudra is present, waiting
 *   "listening" → Microphone active, capturing speech
 *   "thinking"  → Waiting for AI response
 *   "speaking"  → Playing TTS audio
 *   "error"     → Something failed, recoverable
 *
 * Renders 3D Canvas via PresenceScene, and DOM HUD layered on top.
 */

const STATES = {
    IDLE: "idle",
    LISTENING: "listening",
    THINKING: "thinking",
    SPEAKING: "speaking",
    ERROR: "error",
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
    const [statusText, setStatusText] = useState("How can I help you?");
    const [errorText, setErrorText] = useState("");
    const [inputText, setInputText] = useState("");
    const [transcript, setTranscript] = useState("");

    const recognitionRef = useRef(null);
    const audioRef = useRef(null);
    const objectUrlRef = useRef(null);
    const isMountedRef = useRef(true);
    const inputRef = useRef(null);
    const closeBtnRef = useRef(null);
    const sendPresenceMessageRef = useRef(sendPresenceMessage);

    // Keep ref in sync
    useEffect(() => {
        sendPresenceMessageRef.current = sendPresenceMessage;
    }, [sendPresenceMessage]);

    /* ── Mount / Unmount ───────────────────────────── */
    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            cleanupAudio();
            cleanupRecognition();
            import("../../lib/presenceAudio").then((mod) => {
                mod.presenceAudioAnalyzer.cleanup();
            });
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* ── Focus management when opening ─────────────── */
    useEffect(() => {
        if (isOpen) {
            setState(STATES.IDLE);
            setStatusText("How can I help you?");
            setErrorText("");
            setInputText("");
            setTranscript("");
            // Focus the close button or input after mount
            requestAnimationFrame(() => {
                inputRef.current?.focus();
            });
        } else {
            cleanupAudio();
            cleanupRecognition();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    /* ── React to AI responding state from parent ──── */
    useEffect(() => {
        if (!isOpen) return;
        if (isAiResponding && state !== STATES.THINKING) {
            setState(STATES.THINKING);
            setStatusText("Processing your request...");
        }
    }, [isAiResponding, isOpen, state]);

    /* ── React to presenceReply from parent ─────────── */
    useEffect(() => {
        if (!isOpen || !presenceReply) return;

        setState(STATES.IDLE);
        setStatusText(presenceReply.length > 120 ? presenceReply.slice(0, 117) + "..." : presenceReply);

        // Auto-TTS: speak the reply
        speakResponse(presenceReply);

        // Clear the reply from parent state so it doesn't re-trigger
        clearPresenceReply?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [presenceReply, isOpen]);

    /* ── Cleanup helpers ───────────────────────────── */
    const cleanupAudio = useCallback(() => {
        if (audioRef.current) {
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
        if (recognitionRef.current) {
            try { recognitionRef.current.abort(); } catch { /* noop */ }
            recognitionRef.current = null;
        }
    }, []);

    /* ── Close handler ─────────────────────────────── */
    const handleClose = useCallback(() => {
        cleanupAudio();
        cleanupRecognition();
        setState(STATES.IDLE);
        onClose();
    }, [onClose, cleanupAudio, cleanupRecognition]);

    /* ── Speech Recognition (STT) ──────────────────── */
    const startListening = useCallback(() => {
        if (state === STATES.LISTENING || state === STATES.THINKING) return;

        const SpeechRecognition = typeof window !== "undefined"
            ? window.SpeechRecognition || window.webkitSpeechRecognition
            : null;

        if (!SpeechRecognition) {
            setState(STATES.ERROR);
            setErrorText("Speech recognition is not supported in this browser.");
            return;
        }

        cleanupAudio(); // stop any playing audio

        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        recognition.onresult = (event) => {
            let interimTranscript = "";
            let finalTranscript = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const t = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                    finalTranscript += t;
                } else {
                    interimTranscript += t;
                }
            }
            if (finalTranscript) {
                setTranscript(finalTranscript);
                setStatusText(finalTranscript);
            } else if (interimTranscript) {
                setStatusText(interimTranscript + "...");
            }
        };

        recognition.onerror = (event) => {
            if (event.error === "not-allowed" || event.error === "permission-denied") {
                setState(STATES.ERROR);
                setErrorText("Microphone access denied. Please allow microphone permission.");
            } else if (event.error === "no-speech") {
                setState(STATES.IDLE);
                setStatusText("No speech detected. Try again.");
            } else if (event.error !== "aborted") {
                setState(STATES.ERROR);
                setErrorText("Could not recognize speech. Please try again.");
            }
        };

        recognition.onend = () => {
            if (!isMountedRef.current) return;
            recognitionRef.current = null;

            setTranscript((currentTranscript) => {
                if (currentTranscript.trim()) {
                    const trimmed = currentTranscript.trim();
                    setTimeout(() => {
                        if (isMountedRef.current) {
                            setState(STATES.THINKING);
                            setStatusText("Processing your request...");
                            setInputText("");
                            sendPresenceMessageRef.current(trimmed);
                        }
                    }, 100);
                } else {
                    setState(STATES.IDLE);
                    setStatusText("How can I help you?");
                }
                return "";
            });
        };

        recognitionRef.current = recognition;

        try {
            recognition.start();
            setState(STATES.LISTENING);
            setStatusText("Listening...");
            setErrorText("");
            setTranscript("");
        } catch {
            setState(STATES.ERROR);
            setErrorText("Failed to start voice input.");
        }
    }, [state, cleanupAudio]);

    const stopListening = useCallback(() => {
        if (recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch { /* noop */ }
        }
    }, []);

    /* ── Send message via parent ───────────────────── */
    const handleSendMessage = useCallback((text) => {
        const trimmed = (text || inputText).trim();
        if (!trimmed) return;

        setState(STATES.THINKING);
        setStatusText("Processing your request...");
        setInputText("");
        sendPresenceMessage(trimmed);
    }, [inputText, sendPresenceMessage]);

    /* ── TTS Playback (reuses existing /api/voice) ── */
    const speakResponse = useCallback(async (text) => {
        if (!text || text.length === 0) return;

        const ttsText = text.length > 1800 ? text.slice(0, 1800) + "..." : text;

        try {
            cleanupAudio();
            setState(STATES.SPEAKING);
            setStatusText(text.length > 120 ? text.slice(0, 117) + "..." : text);

            const res = await fetch("/api/voice", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: ttsText }),
            });

            if (!res.ok) {
                if (isMountedRef.current) setState(STATES.IDLE);
                return;
            }

            const audioBuffer = await res.arrayBuffer();
            const blob = new Blob([audioBuffer], { type: "audio/mpeg" });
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

            audio.onended = () => {
                if (isMountedRef.current) {
                    setState(STATES.IDLE);
                    setStatusText("How can I help you?");
                }
                URL.revokeObjectURL(url);
                if (objectUrlRef.current === url) objectUrlRef.current = null;
            };

            audio.onerror = () => {
                if (isMountedRef.current) setState(STATES.IDLE);
                URL.revokeObjectURL(url);
                if (objectUrlRef.current === url) objectUrlRef.current = null;
            };

            // Initialize Audio Analyzer immediately before play
            import("../../lib/presenceAudio").then((mod) => {
                mod.presenceAudioAnalyzer.init(audio);
            });

            audio.play();
        } catch {
            if (isMountedRef.current) setState(STATES.IDLE);
        }
    }, [cleanupAudio]);

    /* ── Retry from error ──────────────────────────── */
    const handleRetry = useCallback(() => {
        setState(STATES.IDLE);
        setErrorText("");
        setStatusText("How can I help you?");
    }, []);

    if (!isOpen) return null;

    /* ── Render ────────────────────────────────────── */
    const isListening = state === STATES.LISTENING;
    const isThinking = state === STATES.THINKING;
    const isSpeaking = state === STATES.SPEAKING;
    const isError = state === STATES.ERROR;
    const isIdle = state === STATES.IDLE;

    return (
        <div
            className="fixed inset-0 z-[100] rudra-presence-backdrop overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Rudra Presence Mode"
        >
            {/* 3D Visual Engine Layer */}
            {/* The PresenceScene receives the state but manages its own render loop */}
            <PresenceScene state={state} />

            {/* DOM UI Layer (HUD) */}
            <div className="relative z-10 w-full h-full flex flex-col pointer-events-none">
                
                {/* Close Button */}
                <button
                    ref={closeBtnRef}
                    onClick={handleClose}
                    aria-label="Close Rudra Presence Mode"
                    className="absolute top-4 right-4 sm:top-6 sm:right-6 w-10 h-10 rounded-full flex items-center justify-center bg-white/[0.06] border border-white/[0.1] text-[var(--text-muted)] hover:text-white hover:bg-white/[0.12] hover:border-[var(--accent-color)]/30 transition-all duration-300 cursor-pointer backdrop-blur-sm pointer-events-auto"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>

                {/* Main HUD Container (positioned towards bottom to avoid blocking 3D center) */}
                <div className="mt-auto mb-16 sm:mb-24 flex flex-col items-center gap-6 sm:gap-8 select-none w-full pointer-events-auto">
                    
                    {/* ── STATUS TEXT ────────────────────────── */}
                    <div className="text-center max-w-md px-6">
                        {isError ? (
                            <div className="flex flex-col items-center gap-3 animate-fade-in">
                                <p className="text-red-400 text-sm font-medium">{errorText}</p>
                                <button
                                    onClick={handleRetry}
                                    className="text-xs font-semibold text-[var(--accent-color)] hover:underline cursor-pointer bg-transparent border-none outline-none"
                                >
                                    Try Again
                                </button>
                            </div>
                        ) : (
                            <p className={`text-sm sm:text-base font-medium leading-relaxed transition-all duration-500 ${
                                isListening ? "text-[var(--accent-color)]" :
                                isThinking ? "text-[var(--text-muted)] animate-pulse" :
                                isSpeaking ? "text-[var(--text-secondary)]" :
                                "text-[var(--text-muted)]"
                            }`}>
                                {statusText}
                            </p>
                        )}

                        {/* State indicator label */}
                        <p className="text-[10px] uppercase tracking-[0.2em] font-bold mt-3 transition-colors duration-300" style={{ color: "var(--text-muted)", opacity: 0.5 }}>
                            {isListening && "● Listening"}
                            {isThinking && "◌ Processing"}
                            {isSpeaking && "◉ Speaking"}
                            {isIdle && "○ Ready"}
                            {isError && "✕ Error"}
                        </p>
                    </div>

                    {/* ── INTERACTION CONTROLS ───────────────── */}
                    <div className="flex items-center gap-3 sm:gap-4 mt-2">
                        {/* Microphone / Listen button */}
                        <button
                            onClick={isListening ? stopListening : startListening}
                            disabled={isThinking}
                            aria-label={isListening ? "Stop listening" : "Start listening"}
                            className={`
                                relative w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center
                                transition-all duration-300 cursor-pointer border
                                ${isThinking
                                    ? "opacity-30 cursor-not-allowed border-transparent bg-white/[0.03]"
                                    : isListening
                                        ? "bg-red-500/15 border-red-500/40 text-red-400 shadow-[0_0_20px_rgba(239,68,68,0.15)]"
                                        : "bg-white/[0.05] border-white/[0.1] text-[var(--text-muted)] hover:text-white hover:bg-white/[0.08] hover:border-[var(--accent-color)]/30"
                                }
                            `}
                        >
                            {isListening ? (
                                <svg className="w-5 h-5 sm:w-6 sm:h-6" viewBox="0 0 24 24" fill="currentColor">
                                    <rect x="6" y="6" width="12" height="12" rx="2" />
                                </svg>
                            ) : (
                                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.8">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 10v2a7 7 0 01-14 0v-2" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 19v4M8 23h8" />
                                </svg>
                            )}
                            {isListening && (
                                <span className="absolute inset-0 rounded-full border-2 border-red-400 animate-ping opacity-30 pointer-events-none" aria-hidden="true" />
                            )}
                        </button>

                        {/* Stop speaking button (only when speaking) */}
                        {isSpeaking && (
                            <button
                                onClick={cleanupAudio}
                                aria-label="Stop speaking"
                                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center bg-white/[0.05] border border-white/[0.1] text-[var(--text-muted)] hover:text-white hover:bg-white/[0.08] transition-all duration-300 cursor-pointer"
                            >
                                <svg className="w-5 h-5 sm:w-6 sm:h-6" viewBox="0 0 24 24" fill="currentColor">
                                    <rect x="6" y="6" width="12" height="12" rx="2" />
                                </svg>
                            </button>
                        )}
                    </div>

                    {/* ── TEXT INPUT ─────────────────────────── */}
                    <div className="w-full max-w-md px-4 sm:px-6 mt-2">
                        <div className="flex items-center gap-2 p-2.5 sm:p-3 rounded-2xl bg-white/[0.04] border border-white/[0.08] backdrop-blur-sm transition-all duration-300 focus-within:border-[var(--accent-color)]/40 focus-within:shadow-[0_0_15px_var(--accent-glow)]">
                            <input
                                ref={inputRef}
                                type="text"
                                placeholder="Type to Rudra..."
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && inputText.trim()) {
                                        e.preventDefault();
                                        handleSendMessage(inputText.trim());
                                    }
                                }}
                                disabled={isThinking}
                                className="flex-1 bg-transparent outline-none text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)]/50 font-medium px-2 py-1.5 min-w-0"
                            />
                            {inputText.trim() && (
                                <button
                                    onClick={() => handleSendMessage(inputText.trim())}
                                    disabled={isThinking}
                                    aria-label="Send message"
                                    className="p-2 rounded-xl bg-[var(--accent-color)] text-white hover:shadow-[0_0_12px_var(--accent-glow)] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shrink-0"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                                    </svg>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
