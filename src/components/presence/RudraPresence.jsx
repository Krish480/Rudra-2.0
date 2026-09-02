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

/** Maximum consecutive recognition restarts without a result before giving up. */
const MAX_RESTART_ATTEMPTS = 3;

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
    const transcriptRef = useRef("");
    const hasErrorRef = useRef(false);
    const inputRef = useRef(null);
    const closeBtnRef = useRef(null);
    const sendPresenceMessageRef = useRef(sendPresenceMessage);
    const stateRef = useRef(state);
    const recognitionActiveRef = useRef(false);
    /** Tracks consecutive recognition sessions that ended without a result. */
    const restartCountRef = useRef(0);

    // Keep sendPresenceMessage ref in sync
    useEffect(() => {
        sendPresenceMessageRef.current = sendPresenceMessage;
    }, [sendPresenceMessage]);

    /**
     * Synchronous state transition — updates stateRef.current immediately
     * AND schedules the React state update. This ensures that any code
     * reading stateRef.current after a transition sees the new value
     * without waiting for React's async commit cycle.
     */
    const transitionState = useCallback((nextState) => {
        const prev = stateRef.current;
        stateRef.current = nextState;
        setState(nextState);
        if (prev !== nextState) {
            console.log(`[PRESENCE STATE] ${prev} → ${nextState}`);
        }
    }, []);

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
            console.log("[PRESENCE 01] Presence opened");
            transitionState(STATES.IDLE);
            setStatusText("How can I help you?");
            setErrorText("");
            setInputText("");
            setTranscript("");
            restartCountRef.current = 0;
            
            // Focus the close button or input after mount
            requestAnimationFrame(() => {
                inputRef.current?.focus();
            });
            
            // Automatic Greeting
            console.log("[PRESENCE 02] Greeting started");
            speakResponse("Hello, this is Rudra. How may I help you?");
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
        if (isAiResponding && stateRef.current !== STATES.THINKING) {
            transitionState(STATES.THINKING);
            setStatusText("Processing your request...");
        }
    }, [isAiResponding, isOpen, state, transitionState]);

    /* ── React to presenceReply from parent ─────────── */
    useEffect(() => {
        if (!isOpen || !presenceReply) return;

        transitionState(STATES.IDLE);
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
        console.log("[PRESENCE STT 11] cleanup called");
        if (recognitionRef.current) {
            try {
                recognitionRef.current.onstart = null;
                recognitionRef.current.onresult = null;
                recognitionRef.current.onerror = null;
                recognitionRef.current.onend = null;
                recognitionRef.current.abort();
            } catch { /* noop */ }
            recognitionRef.current = null;
        }
        transcriptRef.current = "";
        recognitionActiveRef.current = false;
    }, []);

    /* ── Close handler ─────────────────────────────── */
    const handleClose = useCallback(() => {
        cleanupAudio();
        cleanupRecognition();
        transitionState(STATES.IDLE);
        onClose();
    }, [onClose, cleanupAudio, cleanupRecognition, transitionState]);

    /* ── Speech Recognition (STT) ──────────────────── */
    const startListening = useCallback(() => {
        console.log("[PRESENCE STT] startListening attempt", {
            stateRef: stateRef.current,
            recognitionActive: recognitionActiveRef.current,
        });
        // Guard: don't start if already listening, thinking, or speaking
        if (stateRef.current === STATES.LISTENING || stateRef.current === STATES.THINKING || stateRef.current === STATES.SPEAKING) {
            console.log("[PRESENCE STT] startListening blocked — state:", stateRef.current);
            return;
        }
        // Guard: don't start if a recognition session is already active
        if (recognitionActiveRef.current) {
            console.log("[PRESENCE STT] startListening blocked — recognitionActiveRef is true");
            return;
        }
        // Guard: clean up any stale reference without aborting (it already ended)
        if (recognitionRef.current) {
            recognitionRef.current.onstart = null;
            recognitionRef.current.onresult = null;
            recognitionRef.current.onerror = null;
            recognitionRef.current.onend = null;
            recognitionRef.current = null;
        }

        const SpeechRecognitionCtor = typeof window !== "undefined"
            ? window.SpeechRecognition || window.webkitSpeechRecognition
            : null;

        if (!SpeechRecognitionCtor) {
            console.error("[PRESENCE STT] SpeechRecognition API not available");
            transitionState(STATES.ERROR);
            setErrorText("Speech recognition is not supported in this browser.");
            return;
        }

        console.log("[PRESENCE STT 01] constructor created");

        const recognition = new SpeechRecognitionCtor();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        console.log("[PRESENCE STT 02] configuration", {
            continuous: recognition.continuous,
            interimResults: recognition.interimResults,
            lang: recognition.lang,
        });

        recognition.onstart = () => {
            console.log("[PRESENCE STT 04] onstart fired");
            console.log("[PRESENCE 04] Listening started");
            recognitionActiveRef.current = true;
        };

        recognition.onresult = (event) => {
            console.log("[PRESENCE STT 05] onresult fired");
            let interimTranscript = "";
            let finalTranscript = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const t = event.results[i][0].transcript;
                const confidence = event.results[i][0].confidence;
                console.log("[PRESENCE STT 06] result details", {
                    index: i,
                    isFinal: event.results[i].isFinal,
                    transcript: t,
                    confidence,
                });
                if (event.results[i].isFinal) {
                    finalTranscript += t;
                } else {
                    interimTranscript += t;
                }
            }
            if (finalTranscript) {
                console.log(`[PRESENCE STT 07] final transcript: "${finalTranscript}"`);
                console.log(`[PRESENCE 05] Speech recognition result\nisFinal: true\ntranscript: "${finalTranscript}"`);
                console.log(`[PRESENCE 06] Final transcript\n"${finalTranscript}"`);
                setTranscript(finalTranscript);
                transcriptRef.current = finalTranscript;
                setStatusText(finalTranscript);
                // Reset restart counter on successful result
                restartCountRef.current = 0;
            } else if (interimTranscript) {
                console.log(`[PRESENCE 05] Speech recognition result\nisFinal: false\ntranscript: "${interimTranscript}"`);
                transcriptRef.current = interimTranscript;
                setStatusText(interimTranscript + "...");
            }
        };

        recognition.onerror = (event) => {
            console.error("[PRESENCE STT 08] onerror fired", {
                error: event.error,
                message: event.message,
            });

            // "no-speech" is recoverable — don't set hasErrorRef so onend can handle gracefully
            if (event.error === "no-speech") {
                // Don't flag as hard error — just let onend handle the empty transcript
                console.log("[PRESENCE STT] no-speech — will allow restart in onend");
                return;
            }

            hasErrorRef.current = true;

            if (event.error === "not-allowed" || event.error === "permission-denied") {
                transitionState(STATES.ERROR);
                setErrorText("Microphone permission was denied. Please allow microphone access in your browser settings.");
            } else if (event.error === "audio-capture") {
                transitionState(STATES.ERROR);
                setErrorText("Microphone could not be accessed. Check that no other app is using it.");
            } else if (event.error === "network") {
                transitionState(STATES.ERROR);
                setErrorText("Speech recognition service is unavailable (check browser support or network).");
            } else if (event.error === "service-not-allowed") {
                transitionState(STATES.ERROR);
                setErrorText("Speech recognition service not allowed.");
            } else if (event.error === "language-not-supported") {
                transitionState(STATES.ERROR);
                setErrorText("Language not supported.");
            } else if (event.error !== "aborted") {
                transitionState(STATES.ERROR);
                setErrorText("Could not recognize speech. Please try again.");
            }
        };

        recognition.onend = () => {
            console.log("[PRESENCE STT 09] onend fired", {
                transcript: transcriptRef.current,
                hasError: hasErrorRef.current,
                state: stateRef.current,
            });
            console.log("[PRESENCE 07] Recognition ended");
            recognitionActiveRef.current = false;
            if (!isMountedRef.current) return;

            // Detach handlers to prevent ghost callbacks
            recognition.onstart = null;
            recognition.onresult = null;
            recognition.onerror = null;
            recognition.onend = null;
            recognitionRef.current = null;

            const textToProcess = (transcriptRef.current || "").trim();
            setTranscript("");
            transcriptRef.current = "";
            
            if (textToProcess && !hasErrorRef.current) {
                // SUCCESS: Got a transcript — send it
                console.log("[PRESENCE 08] Sending presence message\n\"" + textToProcess + "\"");
                restartCountRef.current = 0;
                transitionState(STATES.THINKING);
                setStatusText("Processing your request...");
                setInputText("");
                sendPresenceMessageRef.current(textToProcess);
            } else if (!hasErrorRef.current) {
                // No transcript, no hard error — possibly no-speech or immediate end.
                // Allow limited automatic restart so the mic stays open for the user.
                restartCountRef.current += 1;
                console.log("[PRESENCE STT 10] restart requested", {
                    attempt: restartCountRef.current,
                    max: MAX_RESTART_ATTEMPTS,
                });

                if (restartCountRef.current < MAX_RESTART_ATTEMPTS && stateRef.current === STATES.LISTENING) {
                    // Keep state as LISTENING so the guard allows restart.
                    // Transition to IDLE so startListening's guard accepts.
                    transitionState(STATES.IDLE);
                    // Small delay before restarting to avoid tight loop
                    setTimeout(() => {
                        if (isMountedRef.current && stateRef.current === STATES.IDLE) {
                            startListeningInternal();
                        }
                    }, 400);
                } else {
                    transitionState(STATES.IDLE);
                    setStatusText("Tap the microphone to speak.");
                }
            }
            // If hasErrorRef.current is true, onerror already set the state — don't override.
        };

        recognitionRef.current = recognition;

        try {
            // Reset error flag BEFORE start() so any synchronous errors set it correctly
            hasErrorRef.current = false;
            console.log("[PRESENCE STT 03] start() called");
            recognition.start();
            transitionState(STATES.LISTENING);
            setStatusText("Listening...");
            setErrorText("");
            setTranscript("");
            transcriptRef.current = "";
        } catch (e) {
            console.error("[PRESENCE ERROR] recognition.start failed", e.name, e.message);
            recognitionActiveRef.current = false;
            recognitionRef.current = null;
            if (e.name === "InvalidStateError") {
                console.warn("Speech recognition already started — ignoring.");
            } else {
                transitionState(STATES.ERROR);
                setErrorText("Failed to start voice input.");
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [transitionState]);

    /**
     * Internal restart helper — creates a fresh recognition instance.
     * Used by onend for automatic restart after no-speech.
     * Separated to avoid useCallback dependency complexity.
     */
    const startListeningInternal = startListening;

    const stopListening = useCallback(() => {
        if (recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch { /* noop */ }
        }
    }, []);

    /* ── Send message via parent ───────────────────── */
    const handleSendMessage = useCallback((text) => {
        const trimmed = (text || inputText).trim();
        if (!trimmed) return;

        transitionState(STATES.THINKING);
        setStatusText("Processing your request...");
        setInputText("");
        sendPresenceMessage(trimmed);
    }, [inputText, sendPresenceMessage, transitionState]);

    /* ── TTS Playback (reuses existing /api/voice) ── */
    const speakResponse = useCallback(async (text) => {
        if (!text || text.length === 0) return;

        const ttsText = text.length > 1800 ? text.slice(0, 1800) + "..." : text;

        try {
            // Stop any existing audio before starting new TTS
            cleanupAudio();

            transitionState(STATES.SPEAKING);
            setStatusText(text.length > 120 ? text.slice(0, 117) + "..." : text);

            console.log("[PRESENCE 15] TTS request starting");
            const res = await fetch("/api/voice", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: ttsText }),
            });

            if (!res.ok) {
                if (isMountedRef.current) transitionState(STATES.IDLE);
                return;
            }
            console.log("[PRESENCE 16] TTS response received");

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
                // Detach handlers immediately to prevent phantom events
                audio.onended = null;
                audio.onerror = null;
                console.log("[PRESENCE 18] Audio ended (Greeting or response)");

                // Revoke the object URL for this specific playback
                URL.revokeObjectURL(url);
                if (objectUrlRef.current === url) objectUrlRef.current = null;

                if (isMountedRef.current) {
                    console.log("[PRESENCE 19] Returning to listening");
                    // CRITICAL STATE TRANSITION:
                    // Transition to IDLE synchronously BEFORE scheduling startListening.
                    // This ensures stateRef.current is IDLE when startListening runs,
                    // so the state guard (which blocks SPEAKING) allows the call.
                    transitionState(STATES.IDLE);
                    restartCountRef.current = 0;
                    // Delay recognition start to let browser release audio hardware.
                    setTimeout(() => {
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
                    setStatusText("How can I help you?");
                }
                URL.revokeObjectURL(url);
                if (objectUrlRef.current === url) objectUrlRef.current = null;
            };

            // Initialize Audio Analyzer immediately before play
            import("../../lib/presenceAudio").then((mod) => {
                mod.presenceAudioAnalyzer.init(audio);
            });

            console.log("[PRESENCE 17] Speaking started");
            audio.play();
        } catch {
            if (isMountedRef.current) transitionState(STATES.IDLE);
        }
    }, [cleanupAudio, startListening, transitionState]);

    /* ── Retry from error ──────────────────────────── */
    const handleRetry = useCallback(() => {
        transitionState(STATES.IDLE);
        setErrorText("");
        setStatusText("How can I help you?");
    }, [transitionState]);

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
                    {/* Text overlays removed as per Task 6A.7 requirement for Pure Presence */}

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

                </div>
            </div>
        </div>
    );
}
