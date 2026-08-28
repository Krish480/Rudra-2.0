"use client";

import React, { useState, useEffect, useRef } from "react";
import MarkdownRenderer from "../markdown/MarkdownRenderer";

// Stateless global locks to ensure only one voice can play simultaneously in the system
let activeAudio = null;
let stopActiveAudio = null;

const MessageBubble = ({ role, content, isLatestAssistantMessage }) => {
    const [displayedContent, setDisplayedContent] = useState("");
    const [isStreaming, setIsStreaming] = useState(false);
    const [audioState, setAudioState] = useState("idle"); // "idle" | "loading" | "playing"
    const [voiceError, setVoiceError] = useState("");

    const objectUrlRef = useRef(null);
    const audioRef = useRef(null);
    const isMountedRef = useRef(true);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            // If this bubble's audio is currently playing/active, stop it
            if (audioRef.current && activeAudio === audioRef.current) {
                if (stopActiveAudio) {
                    stopActiveAudio();
                }
            }
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
            }
        };
    }, []);



    /* ChatGPT Typewriter Streaming Effect */
    useEffect(() => {
        if (role === "assistant" && isLatestAssistantMessage) {
            setIsStreaming(true);
            setDisplayedContent("");

            const words = (content || "").split(" ");
            let currentWordIndex = 0;

            const interval = setInterval(() => {
                if (currentWordIndex < words.length) {
                    const wordToAdd = words[currentWordIndex];
                    setDisplayedContent((prev) => {
                        const nextSpace = prev ? " " : "";
                        return prev + nextSpace + wordToAdd;
                    });
                    currentWordIndex++;
                } else {
                    clearInterval(interval);
                    setIsStreaming(false);
                }
            }, 60); // 60ms typewriter word pacing

            return () => clearInterval(interval);
        } else {
            setDisplayedContent(content || "");
            setIsStreaming(false);
        }
    }, [content, role, isLatestAssistantMessage]);

    // Handle voice playback triggers
    const handleVoiceClick = async () => {
        if (audioState === "loading") return;

        if (audioState === "playing") {
            if (stopActiveAudio) {
                stopActiveAudio();
            }
            return;
        }

        if (activeAudio && audioState === "idle") {
            if (stopActiveAudio) {
                stopActiveAudio();
            }
            activeAudio.play();
            setAudioState("playing");
            return;
        }

        try {
            setVoiceError("");
            setAudioState("loading");

            // Stop any other active voice playback globally
            if (stopActiveAudio) {
                stopActiveAudio();
            }

            // Request ElevenLabs audio generation from the server
            const res = await fetch("/api/voice", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ text: content })
            });

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                throw new Error(errorData.message || "Voice generation failed.");
            }

            const audioBuffer = await res.arrayBuffer();
            const blob = new Blob([audioBuffer], { type: "audio/mpeg" });
            
            // If there's an existing object URL for this bubble, revoke it first
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
                objectUrlRef.current = null;
            }

            const url = URL.createObjectURL(blob);
            objectUrlRef.current = url;
            const audio = new Audio(url);
            audioRef.current = audio;

            activeAudio = audio;
            stopActiveAudio = () => {
                audio.pause();
                if (isMountedRef.current) {
                    setAudioState("idle");
                }
                activeAudio = null;
                stopActiveAudio = null;
                URL.revokeObjectURL(url);
                if (objectUrlRef.current === url) {
                    objectUrlRef.current = null;
                }
            };

            audio.onended = () => {
                if (isMountedRef.current) {
                    setAudioState("idle");
                }
                activeAudio = null;
                stopActiveAudio = null;
                URL.revokeObjectURL(url);
                if (objectUrlRef.current === url) {
                    objectUrlRef.current = null;
                }
            };

            audio.onerror = () => {
                if (isMountedRef.current) {
                    setAudioState("idle");
                }
                activeAudio = null;
                stopActiveAudio = null;
                URL.revokeObjectURL(url);
                if (objectUrlRef.current === url) {
                    objectUrlRef.current = null;
                }
            };

            audio.play();
            if (isMountedRef.current) {
                setAudioState("playing");
            }

        } catch (error) {
            console.error("Voice Generation Error:", error.message);
            setVoiceError(error.message || "Voice generation failed.");
            if (isMountedRef.current) {
                setAudioState("idle");
            }
        }
    };

    return (
        <div className={`flex items-start ${role === "user" ? "justify-end" : "justify-start"} animate-fade-in gap-3 select-text`}>
            {/* Assistant Avatar */}
            {role === "assistant" && (
                <div className="w-8 h-8 rounded-full border border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-center shadow-md shrink-0 select-none">
                    <span className="text-[var(--accent-color)] font-extrabold text-xs tracking-wider">R</span>
                </div>
            )}

            <div
                className={`max-w-2xl px-5 py-3.5 rounded-2xl text-sm leading-relaxed ${
                    role === "user"
                        ? "bg-[var(--accent-color)] text-white shadow-md rounded-tr-xs"
                        : "bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)] shadow-sm rounded-tl-xs"
                }`}
            >
                {role === "user" ? (
                    <div className="whitespace-pre-wrap">{displayedContent}</div>
                ) : (
                    <MarkdownRenderer content={displayedContent} />
                )}

                {/* Blinking streaming cursor */}
                {isStreaming && (
                    <span className="inline-block w-1.5 h-3.5 bg-[var(--accent-color)] ml-1 rounded-sm animate-pulse"></span>
                )}

                {/* Speaker Toggle and sound wave visualization (only for Assistant messages after typewriter finishes) */}
                {role === "assistant" && !isStreaming && (
                    <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[var(--border-color)] select-none">
                        <button
                            onClick={handleVoiceClick}
                            className={`flex items-center justify-center p-1.5 rounded-lg transition-all duration-300 ${
                                audioState === "playing"
                                    ? "bg-[var(--accent-color)]/10 text-[var(--accent-color)]"
                                    : "hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                            title={
                                audioState === "loading"
                                    ? "Generating speech..."
                                    : audioState === "playing"
                                    ? "Pause voice"
                                    : "Listen response"
                            }
                            disabled={audioState === "loading"}
                        >
                            {audioState === "loading" ? (
                                <svg className="animate-spin h-3.5 w-3.5 text-[var(--accent-color)]" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                </svg>
                            ) : audioState === "playing" ? (
                                <svg className="w-3.5 h-3.5 text-[var(--accent-color)] animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            ) : (
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                                </svg>
                            )}
                        </button>

                        {/* Interactive sound wave */}
                        {audioState === "playing" && (
                            <div className="sound-wave-container">
                                <span className="sound-wave-bar"></span>
                                <span className="sound-wave-bar"></span>
                                <span className="sound-wave-bar"></span>
                                <span className="sound-wave-bar"></span>
                                <span className="sound-wave-bar"></span>
                                <span className="text-[10px] text-[var(--accent-color)] font-bold uppercase tracking-widest pl-1.5 shimmer-pulse">
                                    Speaking
                                </span>
                            </div>
                        )}

                        {voiceError && (
                            <span className="text-[10px] text-red-400 font-medium ml-2 animate-fade-in flex items-center gap-1.5">
                                ⚠️ {voiceError}
                                <button 
                                    onClick={() => setVoiceError("")}
                                    className="hover:text-white transition-colors cursor-pointer opacity-70 hover:opacity-100 font-bold ml-1 bg-transparent border-none outline-none"
                                >
                                    ✕
                                </button>
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* User Avatar */}
            {role === "user" && (
                <div className="w-8 h-8 rounded-full border border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-center shadow-md shrink-0 select-none">
                    <span className="text-[var(--text-muted)] font-semibold text-xs">U</span>
                </div>
            )}
        </div>
    );
};

export default MessageBubble;
