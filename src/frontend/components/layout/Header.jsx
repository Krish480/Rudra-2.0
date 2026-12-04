"use client";

import Image from "next/image";
import Link from "next/link";
import ThemeToggle from "../theme/ThemeToggle";
import AiVoiceSettings from "../settings/AiVoiceSettings";
import UserAvatar from "../auth/UserAvatar";

export default function Header({ sidebarOpen, onToggleSidebar, activeTitle, user }) {
  return (
    <header className="h-14 shrink-0 w-full flex items-center justify-between gap-2 px-3 sm:px-5 border-b border-[var(--border-color)] backdrop-blur-md bg-[var(--bg-header)] z-30 select-none transition-colors duration-300">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[var(--bg-card)]/80 border border-[var(--border-color)] hover:border-[var(--accent-color)] text-[var(--text-secondary)] hover:text-[var(--accent-color)] active:scale-95 transition-all duration-200 shadow-sm cursor-pointer shrink-0"
          title={sidebarOpen ? "Close Sidebar" : "Open Sidebar"}
          aria-label={sidebarOpen ? "Close Sidebar" : "Open Sidebar"}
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
            <h1 className="font-bold text-xs sm:text-sm tracking-wide text-[var(--text-primary)] truncate max-w-[140px] sm:max-w-[280px] md:max-w-[380px]">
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

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <AiVoiceSettings variant="popover" />
        <ThemeToggle />
        <Link
          href="/profile"
          title="Profile & Memory Settings"
          aria-label="Open Profile"
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:ring-2 hover:ring-[var(--accent-color)]/40 transition-all"
        >
          <UserAvatar user={user} sizeClass="w-9 h-9 text-xs" roundedClass="rounded-xl" />
        </Link>
      </div>
    </header>
  );
}
