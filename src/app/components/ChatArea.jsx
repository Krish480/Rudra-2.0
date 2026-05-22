"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import MessageBubble from "./MessageBubble.jsx";

export default function ChatArea({ messages, loading }) {
    const chatEndRef = useRef(null);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    /* EMPTY STATE (Landing) */
    if (messages.length === 0) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center px-6 text-center select-none">
                <div className="relative w-20 h-20 mb-4 drop-shadow-[0_0_15px_rgba(249,115,22,0.3)] animate-bounce-slow">
                    <Image
                        src="/Rudra logo.png"
                        fill
                        className="object-contain opacity-90"
                        alt="Rudra"
                        priority
                    />
                </div>

                <h1 className="text-4xl font-extrabold mt-4 tracking-wide bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">
                    What are we building today?
                </h1>

                <p className="mt-3 text-[var(--text-muted)] max-w-xl text-sm leading-relaxed">
                    Rudra AI helps you code, study, build projects and think clearly.
                    Choose a direction or start typing below.
                </p>

                {/* Quick Action Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8 max-w-xl w-full">
                    <button className="quick-card cursor-pointer text-left hover:scale-[1.02] active:scale-100 transition-all">
                        <div className="font-semibold text-white mb-1">🚀 Build a Project</div>
                        <div className="text-xs text-[var(--text-muted)]">Code a web app, server, or API step-by-step.</div>
                    </button>

                    <button className="quick-card cursor-pointer text-left hover:scale-[1.02] active:scale-100 transition-all">
                        <div className="font-semibold text-white mb-1">💻 Coding Help</div>
                        <div className="text-xs text-[var(--text-muted)]">Debug errors, review syntax, or write functions.</div>
                    </button>

                    <button className="quick-card cursor-pointer text-left hover:scale-[1.02] active:scale-100 transition-all">
                        <div className="font-semibold text-white mb-1">📚 Study Assistant</div>
                        <div className="text-xs text-[var(--text-muted)]">Summarize complex articles, or prepare for tests.</div>
                    </button>

                    <button className="quick-card cursor-pointer text-left hover:scale-[1.02] active:scale-100 transition-all">
                        <div className="font-semibold text-white mb-1">🎯 Career Guidance</div>
                        <div className="text-xs text-[var(--text-muted)]">Review resume structure or practice mock interviews.</div>
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto px-6 sm:px-12 py-10 space-y-6">
            {messages.map((msg, index) => {
                const isLatestAssistant = index === messages.length - 1 && msg.role === "assistant";
                return (
                    <MessageBubble
                        key={index}
                        role={msg.role}
                        content={msg.content}
                        isLatestAssistantMessage={isLatestAssistant}
                    />
                );
            })}

            {/* Bouncing Typing Indicator */}
            {loading && (
                <div className="flex items-start justify-start animate-fade-in gap-3">
                    <div className="w-8 h-8 rounded-full border border-orange-500/20 bg-[#0e131f] flex items-center justify-center shadow-md shrink-0">
                        <span className="text-orange-400 font-extrabold text-xs tracking-wider">R</span>
                    </div>
                    <div className="bg-[var(--bg-card)] border border-[var(--border-color)] text-gray-200 px-5 py-3 rounded-2xl shadow-sm rounded-tl-xs flex items-center gap-1 min-w-[70px] justify-center">
                        <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
                        <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                        <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
                    </div>
                </div>
            )}

            <div ref={chatEndRef}></div>
        </div>
    );
}