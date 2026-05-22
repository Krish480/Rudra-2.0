import React, { useState, useEffect } from "react";
import MarkdownRenderer from "./MarkdownRenderer.jsx";

// Global references to manage active voice playback across ALL bubbles
let activeAudio = null;
let stopActiveAudio = null;

const MessageBubble = ({ role, content, isLatestAssistantMessage }) => {
    const [displayedContent, setDisplayedContent] = useState("");
    const [isStreaming, setIsStreaming] = useState(false);
    const [audioState, setAudioState] = useState("idle"); // "idle" | "loading" | "playing" | "paused"

    useEffect(() => {
        // Stream only the latest assistant message for premium ChatGPT-like feel
        if (role === "assistant" && isLatestAssistantMessage && content) {
            setIsStreaming(true);
            let currentText = "";
            const words = content.split(" ");
            let i = 0;
            setDisplayedContent("");

            const timer = setInterval(() => {
                if (i < words.length) {
                    currentText += (i === 0 ? "" : " ") + words[i];
                    setDisplayedContent(currentText);
                    i++;
                } else {
                    clearInterval(timer);
                    setIsStreaming(false);
                }
            }, 35); // 35ms per word is the sweet spot for smooth streaming

            return () => clearInterval(timer);
        } else {
            setDisplayedContent(content);
            setIsStreaming(false);
        }
    }, [content, role, isLatestAssistantMessage]);

    // Cleanup audio on unmount if this specific bubble's audio is playing
    useEffect(() => {
        return () => {
            if (audioState === "playing" && stopActiveAudio) {
                stopActiveAudio();
            }
        };
    }, [audioState]);

    const handleVoiceClick = async () => {
        const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
        if (!token) return;

        if (audioState === "playing") {
            activeAudio?.pause();
            setAudioState("paused");
            return;
        }

        if (audioState === "paused") {
            activeAudio?.play();
            setAudioState("playing");
            return;
        }

        try {
            setAudioState("loading");

            // Stop any other active voice playback globally
            if (stopActiveAudio) {
                stopActiveAudio();
            }

            // Request ElevenLabs audio generation from the server
            const res = await fetch("/api/voice", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ text: content })
            });

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                throw new Error(errorData.message || "Voice generation failed.");
            }

            const audioBuffer = await res.arrayBuffer();
            const blob = new Blob([audioBuffer], { type: "audio/mpeg" });
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);

            activeAudio = audio;
            stopActiveAudio = () => {
                audio.pause();
                setAudioState("idle");
                activeAudio = null;
                stopActiveAudio = null;
            };

            audio.onended = () => {
                setAudioState("idle");
                activeAudio = null;
                stopActiveAudio = null;
            };

            audio.onerror = () => {
                setAudioState("idle");
                activeAudio = null;
                stopActiveAudio = null;
            };

            await audio.play();
            setAudioState("playing");

        } catch (error) {
            console.error("Speech playback error:", error);
            setAudioState("idle");
        }
    };

    return (
        <div className={`flex items-start ${role === "user" ? "justify-end" : "justify-start"} animate-fade-in gap-3`}>
            {/* Assistant Avatar */}
            {role === "assistant" && (
                <div className="w-8 h-8 rounded-full border border-orange-500/20 bg-[#0e131f] flex items-center justify-center shadow-md shrink-0">
                    <span className="text-orange-400 font-extrabold text-xs tracking-wider">R</span>
                </div>
            )}

            <div
                className={`max-w-2xl px-5 py-3.5 rounded-2xl text-sm leading-relaxed ${role === "user"
                        ? "bg-[var(--accent-color)] text-white shadow-md rounded-tr-xs"
                        : "bg-[var(--bg-card)] border border-[var(--border-color)] text-gray-200 shadow-sm rounded-tl-xs"
                    }`}
            >
                {role === "user" ? (
                    <div className="whitespace-pre-wrap">{displayedContent}</div>
                ) : (
                    <MarkdownRenderer content={displayedContent} />
                )}

                {/* Blinking streaming cursor */}
                {isStreaming && (
                    <span className="inline-block w-1.5 h-3.5 bg-orange-400 ml-1 rounded-sm animate-pulse"></span>
                )}

                {/* Speaker Toggle and sound wave visualization (only for Assistant messages after typewriter finishes) */}
                {role === "assistant" && !isStreaming && (
                    <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-800/40 select-none">
                        <button
                            onClick={handleVoiceClick}
                            className={`flex items-center justify-center p-1.5 rounded-lg transition-all duration-300 ${
                                audioState === "playing"
                                    ? "bg-orange-500/10 text-orange-400"
                                    : "hover:bg-gray-850 text-gray-400 hover:text-white"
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
                                <svg className="animate-spin h-3.5 w-3.5 text-orange-400" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                </svg>
                            ) : audioState === "playing" ? (
                                <svg className="w-3.5 h-3.5 text-orange-400 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                                <span className="text-[10px] text-orange-400 font-bold uppercase tracking-widest pl-1.5 shimmer-pulse">
                                    Speaking
                                </span>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* User Avatar */}
            {role === "user" && (
                <div className="w-8 h-8 rounded-full border border-gray-800 bg-gray-900 flex items-center justify-center shadow-md shrink-0">
                    <span className="text-gray-400 font-semibold text-xs">U</span>
                </div>
            )}
        </div>
    );
};

export default MessageBubble;