"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import MessageBubble from "./MessageBubble";

export default function ChatArea({ messages, loading, isChatLoading, onQuickAction }) {
    const chatEndRef = useRef(null);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    /* SKELETON LOADING STATE */
    if (isChatLoading) {
        return (
            <div className="flex-1 overflow-y-auto px-6 sm:px-12 pb-36 space-y-8 select-none scrollbar-thin" style={{ paddingTop: "calc(var(--header-height) + 16px)" }}>
                {/* User message skeleton */}
                <div className="flex items-start justify-end gap-3 animate-pulse">
                    <div className="max-w-md w-2/3 h-16 skeleton-loading"></div>
                    <div className="w-8 h-8 rounded-full skeleton-loading shrink-0"></div>
                </div>

                {/* Assistant response skeleton */}
                <div className="flex items-start justify-start gap-3 animate-pulse">
                    <div className="w-8 h-8 rounded-full skeleton-loading shrink-0"></div>
                    <div className="max-w-lg w-5/6 space-y-3">
                        <div className="h-6 w-1/3 skeleton-loading"></div>
                        <div className="h-28 w-full skeleton-loading"></div>
                        <div className="h-6 w-2/3 skeleton-loading"></div>
                    </div>
                </div>

                {/* User message skeleton */}
                <div className="flex items-start justify-end gap-3 animate-pulse">
                    <div className="max-w-sm w-1/2 h-12 skeleton-loading"></div>
                    <div className="w-8 h-8 rounded-full skeleton-loading shrink-0"></div>
                </div>
            </div>
        );
    }

    /* EMPTY STATE (Landing) */
    if (messages.length === 0) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center px-6 text-center select-none overflow-y-auto scrollbar-thin pb-36" style={{ paddingTop: "calc(var(--header-height) + 16px)" }}>
                <div className="relative w-16 h-16 mb-2 drop-shadow-[0_0_15px_var(--accent-glow)] animate-bounce-slow">
                    <Image
                        src="/Rudra logo.png"
                        fill
                        className="object-contain opacity-95"
                        alt="Rudra"
                        priority
                    />
                </div>

                <h2 className="text-3xl font-black tracking-wide bg-gradient-to-r from-[var(--text-primary)] to-[var(--text-secondary)] bg-clip-text text-transparent">
                    What are we building today?
                </h2>

                <p className="mt-2 text-[var(--text-muted)] max-w-lg text-xs sm:text-sm leading-relaxed">
                    Rudra AI helps you code, study, build projects, and retrieve memories dynamically.
                    Choose a direction or start typing below.
                </p>

                {/* Quick Action Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 max-w-xl w-full">
                    <button 
                        onClick={() => onQuickAction?.("Help me build a new web application step-by-step.")}
                        className="glass-card hover-premium cursor-pointer text-left p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 select-none"
                    >
                        <div className="font-semibold text-[var(--text-primary)] text-xs sm:text-sm mb-0.5 flex items-center gap-2">
                            <span>🚀</span> Build a Project
                        </div>
                        <div className="text-[10px] sm:text-xs text-[var(--text-muted)] leading-relaxed">Code a web app, server, or API step-by-step.</div>
                    </button>

                    <button 
                        onClick={() => onQuickAction?.("I need help debugging a coding error and reviewing my syntax.")}
                        className="glass-card hover-premium cursor-pointer text-left p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 select-none"
                    >
                        <div className="font-semibold text-[var(--text-primary)] text-xs sm:text-sm mb-0.5 flex items-center gap-2">
                            <span>💻</span> Coding Help
                        </div>
                        <div className="text-[10px] sm:text-xs text-[var(--text-muted)] leading-relaxed">Debug errors, review syntax, or write functions.</div>
                    </button>

                    <button 
                        onClick={() => onQuickAction?.("Can you help me summarize a complex topic and prepare a study plan?")}
                        className="glass-card hover-premium cursor-pointer text-left p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 select-none"
                    >
                        <div className="font-semibold text-[var(--text-primary)] text-xs sm:text-sm mb-0.5 flex items-center gap-2">
                            <span>📚</span> Study Assistant
                        </div>
                        <div className="text-[10px] sm:text-xs text-[var(--text-muted)] leading-relaxed">Summarize complex articles, or prepare for tests.</div>
                    </button>

                    <button 
                        onClick={() => onQuickAction?.("Help me review my resume structure and prepare for a mock interview.")}
                        className="glass-card hover-premium cursor-pointer text-left p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 select-none"
                    >
                        <div className="font-semibold text-[var(--text-primary)] text-xs sm:text-sm mb-0.5 flex items-center gap-2">
                            <span>🎯</span> Career Guidance
                        </div>
                        <div className="text-[10px] sm:text-xs text-[var(--text-muted)] leading-relaxed">Review resume structure or practice mock interviews.</div>
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto px-6 sm:px-12 pb-36 space-y-6 scrollbar-thin" style={{ paddingTop: "calc(var(--header-height) + 6rem)" }}>
            {messages.map((msg, index) => {
                const isLatestAssistant = index === messages.length - 1 && msg.role === "assistant";
                return (
                    <MessageBubble
                        key={msg.id}
                        role={msg.role}
                        content={msg.content}
                        isLatestAssistantMessage={isLatestAssistant}
                    />
                );
            })}

            {/* Bouncing Typing Indicator */}
            {loading && (
                <div className="flex items-start justify-start animate-fade-in gap-3">
                    <div className="w-8 h-8 rounded-full border border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-center shadow-md shrink-0 select-none">
                        <span className="text-[var(--accent-color)] font-extrabold text-xs tracking-wider">R</span>
                    </div>
                    <div className="bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)] px-5 py-3 rounded-2xl shadow-sm rounded-tl-xs flex items-center gap-1 min-w-[70px] justify-center select-none">
                        <span className="w-2 h-2 bg-[var(--accent-color)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
                        <span className="w-2 h-2 bg-[var(--accent-color)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                        <span className="w-2 h-2 bg-[var(--accent-color)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
                    </div>
                </div>
            )}

            <div ref={chatEndRef}></div>
        </div>
    );
}
