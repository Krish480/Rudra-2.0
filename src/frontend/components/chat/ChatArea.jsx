"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import MessageBubble from "./MessageBubble";

const STARTER_PROMPTS = [
  {
    icon: "🚀",
    title: "Build a Project",
    subtitle: "Code a web app, server, or API step-by-step.",
    prompt: "Help me build a new web application step-by-step.",
  },
  {
    icon: "💻",
    title: "Coding Help",
    subtitle: "Debug errors, review syntax, or write functions.",
    prompt: "I need help debugging a coding error and reviewing my syntax.",
  },
  {
    icon: "📚",
    title: "Study Assistant",
    subtitle: "Summarize complex articles, or prepare for tests.",
    prompt: "Can you help me summarize a complex topic and prepare a study plan?",
  },
  {
    icon: "🎯",
    title: "Career Guidance",
    subtitle: "Review resume structure or practice mock interviews.",
    prompt: "Help me review my resume structure and prepare for a mock interview.",
  },
];

export default function ChatArea({ messages, loading, isChatLoading, onQuickAction, user }) {
  const scrollContainerRef = useRef(null);
  const chatEndRef = useRef(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollToBottom = useCallback((behavior = "smooth") => {
    chatEndRef.current?.scrollIntoView({ behavior });
  }, []);

  useEffect(() => {
    scrollToBottom("smooth");
  }, [messages, loading, scrollToBottom]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 120);
  }, []);

  /* SKELETON LOADING STATE */
  if (isChatLoading) {
    return (
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-6 select-none scrollbar-thin">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex items-start justify-end gap-3 animate-pulse">
            <div className="max-w-md w-2/3 h-14 skeleton-loading" />
            <div className="w-8 h-8 rounded-full skeleton-loading shrink-0" />
          </div>

          <div className="flex items-start justify-start gap-3 animate-pulse">
            <div className="w-8 h-8 rounded-full skeleton-loading shrink-0" />
            <div className="max-w-lg w-5/6 space-y-3">
              <div className="h-5 w-1/3 skeleton-loading" />
              <div className="h-24 w-full skeleton-loading" />
              <div className="h-5 w-2/3 skeleton-loading" />
            </div>
          </div>

          <div className="flex items-start justify-end gap-3 animate-pulse">
            <div className="max-w-sm w-1/2 h-12 skeleton-loading" />
            <div className="w-8 h-8 rounded-full skeleton-loading shrink-0" />
          </div>
        </div>
      </div>
    );
  }

  /* EMPTY STATE (Landing) */
  if (messages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-6 text-center select-none overflow-y-auto scrollbar-thin">
        <div className="relative w-14 h-14 sm:w-16 sm:h-16 mb-3 drop-shadow-[0_0_15px_var(--accent-glow)] animate-bounce-slow">
          <Image
            src="/Rudra logo.png"
            fill
            className="object-contain opacity-95"
            alt="Rudra"
            priority
          />
        </div>

        <h2 className="text-2xl sm:text-3xl font-black tracking-wide bg-gradient-to-r from-[var(--text-primary)] to-[var(--text-secondary)] bg-clip-text text-transparent">
          {user?.username ? `Hi ${user.username}, what are we building?` : "What are we building today?"}
        </h2>

        <p className="mt-2 text-[var(--text-muted)] max-w-lg text-xs sm:text-sm leading-relaxed px-2">
          Rudra AI helps you code, study, build projects, and retrieve memories dynamically.
          Choose a direction or start typing below.
        </p>

        {/* Responsive Starter Prompt Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-6 max-w-2xl w-full">
          {STARTER_PROMPTS.map((item) => (
            <button
              key={item.title}
              onClick={() => onQuickAction?.(item.prompt)}
              className="glass-card hover-premium cursor-pointer text-left p-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/35 select-none min-h-[76px]"
            >
              <div className="font-semibold text-[var(--text-primary)] text-xs sm:text-sm mb-1 flex items-center gap-2">
                <span>{item.icon}</span>
                <span>{item.title}</span>
              </div>
              <div className="text-[11px] sm:text-xs text-[var(--text-muted)] leading-relaxed">
                {item.subtitle}
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const hasStreamingMessage = messages.some((m) => m.isStreaming);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3 sm:px-6 md:px-10 py-5 space-y-5 scrollbar-thin"
      >
        <div className="max-w-4xl mx-auto space-y-5">
          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              role={msg.role}
              content={msg.content}
              isStreaming={Boolean(msg.isStreaming)}
              user={user}
            />
          ))}

          {/* Bouncing Typing Indicator (shown until first streamed token arrives) */}
          {loading && !hasStreamingMessage && (
            <div className="flex items-start justify-start animate-fade-in gap-2.5 sm:gap-3">
              <div className="w-8 h-8 rounded-xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-center shadow-md shrink-0 select-none">
                <span className="text-[var(--accent-color)] font-extrabold text-xs tracking-wider">R</span>
              </div>
              <div className="bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)] px-4 py-3 rounded-2xl shadow-sm rounded-tl-xs flex items-center gap-1 min-w-[68px] justify-center select-none">
                <span className="w-2 h-2 bg-[var(--accent-color)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 bg-[var(--accent-color)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 bg-[var(--accent-color)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      </div>

      {/* Floating Scroll to Bottom Pill */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={() => scrollToBottom("smooth")}
          aria-label="Scroll to bottom"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-[var(--bg-sidebar)]/90 backdrop-blur-md border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-xs font-semibold text-[var(--text-primary)] shadow-lg flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 animate-fade-in"
        >
          <span>Scroll to bottom</span>
          <svg className="w-3.5 h-3.5 text-[var(--accent-color)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        </button>
      )}
    </div>
  );
}
