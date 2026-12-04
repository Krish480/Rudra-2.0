"use client";

import { useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { BookOpen, ChevronRight, Code2, Compass, Rocket } from "lucide-react";
import { AI_MODEL_OPTIONS, useAiSettings } from "@frontend/lib/aiSettings";
import MessageBubble from "./MessageBubble";

const STARTER_PROMPTS = [
  {
    Icon: Rocket,
    title: "Build a Project",
    subtitle: "Code a web app, server, or API step-by-step.",
    prompt: "Help me build a new web application step-by-step.",
  },
  {
    Icon: Code2,
    title: "Coding Help",
    subtitle: "Debug errors, review syntax, or write functions.",
    prompt: "I need help debugging a coding error and reviewing my syntax.",
  },
  {
    Icon: BookOpen,
    title: "Study Assistant",
    subtitle: "Summarize complex articles, or prepare for tests.",
    prompt: "Can you help me summarize a complex topic and prepare a study plan?",
  },
  {
    Icon: Compass,
    title: "Career Guidance",
    subtitle: "Review resume structure or practice mock interviews.",
    prompt: "Help me review my resume structure and prepare for a mock interview.",
  },
];

export default function ChatArea({
  scrollToBottomTick = 0,
  onScrollBottomChange,
  messages,
  loading,
  isChatLoading,
  onQuickAction,
  onVoiceNotice,
  user,
}) {
  const scrollRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const prevCountRef = useRef(0);
  const wasChatLoadingRef = useRef(false);
  const { selectedModel } = useAiSettings();
  const activeModelLabel =
    AI_MODEL_OPTIONS.find((item) => item.id === selectedModel)?.label || "Auto Router";

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 120;
    onScrollBottomChange?.(distanceFromBottom > 150);
  }, [onScrollBottomChange]);

  useEffect(() => {
    if (scrollToBottomTick === 0) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    isNearBottomRef.current = true;
    onScrollBottomChange?.(false);
  }, [scrollToBottomTick, onScrollBottomChange]);

  useEffect(() => {
    const el = scrollRef.current;

    if (messages.length === 0) {
      isNearBottomRef.current = true;
      prevCountRef.current = 0;
      wasChatLoadingRef.current = isChatLoading;
      onScrollBottomChange?.(false);
      return;
    }

    if (!el) return;

    const lastMsg = messages[messages.length - 1];
    const countIncreased = messages.length > prevCountRef.current;
    const finishedLoadingHistory = wasChatLoadingRef.current && !isChatLoading;

    if (finishedLoadingHistory || (countIncreased && lastMsg?.role === "user")) {
      el.scrollTop = el.scrollHeight;
      isNearBottomRef.current = true;
      onScrollBottomChange?.(false);
    } else if (isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }

    prevCountRef.current = messages.length;
    wasChatLoadingRef.current = isChatLoading;
  }, [messages, loading, isChatLoading, onScrollBottomChange]);

  /* SKELETON LOADING STATE */
  if (isChatLoading) {
    return (
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto relative scrollbar-thin"
      >
        <div className="max-w-3xl mx-auto w-full px-4 py-6 space-y-6 select-none">
          <div className="flex justify-end">
            <div className="max-w-[75%] w-2/3 h-14 skeleton-loading" />
          </div>

          <div className="flex items-start gap-3 w-full">
            <div className="w-8 h-8 rounded-xl skeleton-loading shrink-0" />
            <div className="flex-1 min-w-0 space-y-3">
              <div className="h-5 w-1/3 skeleton-loading" />
              <div className="h-24 w-full skeleton-loading" />
              <div className="h-5 w-2/3 skeleton-loading" />
            </div>
          </div>

          <div className="flex justify-end">
            <div className="max-w-[75%] w-1/2 h-12 skeleton-loading" />
          </div>
        </div>
      </div>
    );
  }

  /* EMPTY STATE (Welcome Hero) */
  if (messages.length === 0) {
    return (
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto relative flex flex-col scrollbar-thin"
      >
        <div className="max-w-3xl mx-auto w-full px-4 py-4 sm:py-8 my-auto flex flex-col items-center text-center select-none">
          <Link
            href="/settings"
            className="mb-3.5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-[var(--border-color)] hover:border-white/20 hover:bg-white/[0.07] text-[11px] sm:text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title="Configure AI model and voice studio"
          >
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]"
            />
            <span>{activeModelLabel}</span>
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
          </Link>

          <div className="relative w-14 h-14 sm:w-16 sm:h-16 mb-3 drop-shadow-[0_0_15px_var(--accent-glow)]">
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

          <p className="mt-2 text-[var(--text-muted)] max-w-lg text-xs sm:text-sm leading-relaxed">
            Rudra AI helps you code, study, build projects, and retrieve memories dynamically.
            Choose a direction or start typing below.
          </p>

          <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-5 sm:mt-6 w-full">
            {STARTER_PROMPTS.map(({ Icon, title, subtitle, prompt }) => (
              <button
                key={title}
                type="button"
                onClick={() => onQuickAction?.(prompt)}
                className="glass-card cursor-pointer text-left p-3.5 sm:p-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/40 hover:border-white/15 hover:bg-white/[0.04] transition-colors select-none flex items-start gap-3"
              >
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[var(--text-primary)] text-xs sm:text-sm mb-0.5">
                    {title}
                  </div>
                  <div className="text-[11px] sm:text-xs text-[var(--text-muted)] leading-relaxed line-clamp-1 sm:line-clamp-2">
                    {subtitle}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const hasStreamingMessage = messages.some((m) => m.isStreaming);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="flex-1 min-h-0 overflow-y-auto relative scrollbar-thin"
    >
      <div className="max-w-3xl mx-auto w-full px-4 py-6 space-y-5">
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            role={msg.role}
            content={msg.content}
            isStreaming={Boolean(msg.isStreaming)}
            onVoiceNotice={onVoiceNotice}
          />
        ))}

        {/* Minimal loading indicator while waiting for first streamed token */}
        {loading && !hasStreamingMessage && (
          <div className="flex items-start gap-3 w-full">
            <div className="w-8 h-8 rounded-xl border border-[var(--border-color)] bg-[var(--bg-sidebar)] flex items-center justify-center shadow-sm shrink-0 select-none">
              <span className="text-[var(--accent-color)] font-extrabold text-xs tracking-wider">R</span>
            </div>
            <div className="bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-muted)] px-4 py-3 rounded-2xl rounded-tl-xs shadow-sm flex items-center gap-2 text-xs font-medium select-none">
              <svg className="animate-spin h-3.5 w-3.5 text-[var(--accent-color)]" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>Thinking...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
