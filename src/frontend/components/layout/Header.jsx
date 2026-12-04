"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { PanelLeft, Plus, Settings } from "lucide-react";

export default function Header({
  sidebarOpen,
  onToggleSidebar,
  activeTitle,
  onNewChat,
  isCreatingChat = false,
}) {
  return (
    <header className="h-14 shrink-0 w-full flex items-center justify-between gap-2 px-3 sm:px-5 border-b border-[var(--border-color)] backdrop-blur-xl bg-[var(--bg-header)] z-30 select-none transition-colors duration-200">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onToggleSidebar}
          className="w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--bg-card)]/70 border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
          title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          aria-expanded={sidebarOpen}
        >
          <PanelLeft className="w-4 h-4" strokeWidth={1.75} />
        </motion.button>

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
            <h1 className="font-semibold text-sm tracking-tight text-[var(--text-primary)] truncate max-w-[160px] sm:max-w-[320px] md:max-w-[420px]">
              {activeTitle || "Rudra 2.0"}
            </h1>
            {activeTitle && (
              <p className="text-[11px] text-[var(--text-muted)] hidden sm:block leading-none mt-0.5">
                Rudra 2.0
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Right Controls: Compact Mobile New Chat + Single Settings Gear */}
      <div className="flex items-center gap-2 shrink-0">
        {onNewChat && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onNewChat}
            disabled={isCreatingChat}
            title="New chat"
            aria-label="New chat"
            className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--bg-card)]/70 border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
          </motion.button>
        )}

        <Link
          href="/settings"
          title="Settings"
          aria-label="Open Settings"
          className="w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--bg-card)]/70 border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <Settings className="w-4 h-4" strokeWidth={1.75} />
        </Link>
      </div>
    </header>
  );
}
