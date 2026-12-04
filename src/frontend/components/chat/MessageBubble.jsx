"use client";

import React, { useState, useEffect, useRef } from "react";
import MarkdownRenderer from "../markdown/MarkdownRenderer";
import { getAiSettings } from "@frontend/lib/aiSettings";

// Stateless global locks to ensure only one voice can play simultaneously in the system
let activeAudio = null;
let stopActiveAudio = null;

const MessageBubble = ({ role, content, isStreaming = false, onVoiceNotice }) => {
  const [audioState, setAudioState] = useState("idle"); // "idle" | "loading" | "playing"
  const [voiceError, setVoiceError] = useState("");
  const [copied, setCopied] = useState(false);

  const objectUrlRef = useRef(null);
  const audioRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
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

  const displayedContent = content || "";

  const handleCopyResponse = async () => {
    if (!displayedContent) return;
    try {
      await navigator.clipboard.writeText(displayedContent);
      setCopied(true);
      setTimeout(() => {
        if (isMountedRef.current) setCopied(false);
      }, 1800);
    } catch {
      /* clipboard permission denied */
    }
  };

  const handleVoiceClick = async () => {
    if (audioState === "loading") return;

    if (audioState === "playing") {
      if (stopActiveAudio) {
        stopActiveAudio();
      }
      return;
    }

    try {
      setVoiceError("");
      setAudioState("loading");

      // Stop any other active voice playback globally
      if (stopActiveAudio) {
        stopActiveAudio();
      }

      const { selectedTtsProvider, selectedVoice } = getAiSettings();

      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: content,
          provider: selectedTtsProvider,
          voiceId: selectedVoice,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const msg = errorData.message || "Voice generation failed.";
        if (
          onVoiceNotice &&
          (errorData.code === "ELEVENLABS_QUOTA_EXCEEDED" ||
            errorData.code === "ELEVENLABS_RATE_LIMITED")
        ) {
          onVoiceNotice(msg);
          if (isMountedRef.current) setAudioState("idle");
          return;
        }
        throw new Error(msg);
      }

      const fallbackNotice = res.headers.get("x-tts-fallback-notice");
      if (fallbackNotice) {
        onVoiceNotice?.(fallbackNotice);
      }

      const contentType = res.headers.get("content-type") || "audio/mpeg";
      const audioBuffer = await res.arrayBuffer();
      const blob = new Blob([audioBuffer], { type: contentType });

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }

      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;

      const cleanupThisAudio = () => {
        if (isMountedRef.current) {
          setAudioState("idle");
        }
        if (activeAudio === audio) {
          activeAudio = null;
          stopActiveAudio = null;
        }
        URL.revokeObjectURL(url);
        if (objectUrlRef.current === url) {
          objectUrlRef.current = null;
        }
      };

      activeAudio = audio;
      stopActiveAudio = () => {
        audio.pause();
        cleanupThisAudio();
      };

      audio.onended = cleanupThisAudio;
      audio.onerror = cleanupThisAudio;

      await audio.play();
      if (isMountedRef.current) {
        setAudioState("playing");
      }
    } catch (error) {
      console.error("Voice Generation Error:", error.message);
      if (stopActiveAudio && audioRef.current && activeAudio === audioRef.current) {
        stopActiveAudio();
      }
      setVoiceError(error.message || "Voice generation failed.");
      if (isMountedRef.current) {
        setAudioState("idle");
      }
    }
  };

  if (role === "user") {
    return (
      <div className="flex justify-end w-full select-text">
        <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-xs px-4 py-3 bg-[var(--accent-color)] text-white text-sm leading-relaxed shadow-md break-words whitespace-pre-wrap">
          {displayedContent}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3 w-full select-text">
      {/* Rudra Avatar */}
      <div className="w-8 h-8 rounded-xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-center shadow-sm shrink-0 select-none">
        <span className="text-[var(--accent-color)] font-extrabold text-xs tracking-wider">R</span>
      </div>

      {/* Assistant Message Card aligned across the rest of the rail */}
      <div className="flex-1 min-w-0 px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl rounded-tl-xs bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)] text-sm leading-relaxed shadow-sm break-words">
        <MarkdownRenderer content={displayedContent} />

        {isStreaming && (
          <span className="inline-block w-1.5 h-3.5 bg-[var(--accent-color)] ml-1 align-middle rounded-sm" />
        )}

        {/* Assistant Action Footer: Listen + Copy + Sound Wave */}
        {!isStreaming && Boolean(displayedContent) && (
          <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2 border-t border-[var(--border-color)] select-none">
            <button
              type="button"
              onClick={handleVoiceClick}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                audioState === "playing"
                  ? "bg-[var(--accent-color)]/15 text-[var(--accent-color)]"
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
                <svg className="w-3.5 h-3.5 text-[var(--accent-color)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ) : (
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyResponse}
              title="Copy response"
              aria-label="Copy response"
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <svg className="w-3.5 h-3.5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-green-400 font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  <span>Copy</span>
                </>
              )}
            </button>

            {audioState === "playing" && (
              <div className="sound-wave-container">
                <span className="sound-wave-bar" />
                <span className="sound-wave-bar" />
                <span className="sound-wave-bar" />
                <span className="sound-wave-bar" />
                <span className="sound-wave-bar" />
                <span className="text-[10px] text-[var(--accent-color)] font-bold uppercase tracking-widest pl-1.5">
                  Speaking
                </span>
              </div>
            )}

            {voiceError && (
              <span className="text-[10px] text-red-400 font-medium ml-1 flex items-center gap-1.5">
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
    </div>
  );
};

export default MessageBubble;
