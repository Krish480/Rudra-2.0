"use client";

import Image from "next/image";
import Link from "next/link";

export default function Header({
  sidebarOpen,
  onToggleSidebar,
  activeTitle,
  onNewChat,
  isCreatingChat = false,
}) {
  return (
    <header className="h-14 shrink-0 w-full flex items-center justify-between gap-2 px-3 sm:px-5 border-b border-[var(--border-color)] backdrop-blur-md bg-[var(--bg-header)] z-30 select-none transition-colors duration-200">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[var(--bg-card)]/80 border border-[var(--border-color)] hover:border-[var(--accent-color)] text-[var(--text-secondary)] hover:text-[var(--accent-color)] transition-colors shadow-sm cursor-pointer shrink-0"
          title={sidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
          aria-label={sidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
          aria-expanded={sidebarOpen}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-7 h-7 shrink-0 drop-shadow-[0_0_8px_var(--accent-glow)]">
            <Image
              src="/Rudra logo.png"
              fill
              className="object-contain"
              alt="Rudra"
              priority
            />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-xs sm:text-sm tracking-wide text-[var(--text-primary)] truncate max-w-[150px] sm:max-w-[300px] md:max-w-[420px]">
              {activeTitle || "Rudra 2.0"}
            </h1>
            {activeTitle && (
              <p className="text-[10px] text-[var(--text-muted)] uppercase tracking-widest hidden sm:block">
                Rudra 2.0
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Right Controls: Compact Mobile New Chat + Single Settings Gear */}
      <div className="flex items-center gap-2 shrink-0">
        {onNewChat && (
          <button
            type="button"
            onClick={onNewChat}
            disabled={isCreatingChat}
            title="New Chat"
            aria-label="New Chat"
            className="md:hidden min-w-[42px] min-h-[42px] px-2.5 rounded-xl flex items-center justify-center bg-[var(--bg-card)]/80 border border-[var(--border-color)] hover:border-[var(--accent-color)] text-[var(--text-secondary)] hover:text-[var(--accent-color)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M12 4v16m8-8H4" />
            </svg>
          </button>
        )}

        <Link
          href="/settings"
          title="Settings"
          aria-label="Open Settings"
          className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center bg-[var(--bg-card)]/80 border border-[var(--border-color)] hover:border-[var(--accent-color)] text-[var(--text-secondary)] hover:text-[var(--accent-color)] transition-colors shadow-sm"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.9"
              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
            />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </Link>
      </div>
    </header>
  );
}
