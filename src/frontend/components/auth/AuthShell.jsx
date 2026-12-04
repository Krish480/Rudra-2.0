"use client";

import Image from "next/image";

/**
 * Shared mobile-first obsidian + amber glassmorphic container for Login & Register views.
 */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="futuristic-bg h-[100dvh] w-full overflow-y-auto px-4 py-6 sm:px-6 sm:py-10 flex flex-col items-center select-none">
      {/* Ambient radial lighting */}
      <div className="fixed top-1/4 left-1/4 w-64 h-64 bg-orange-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-1/4 right-1/4 w-72 h-72 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="glass-card relative z-10 my-auto w-full max-w-md rounded-3xl p-5 sm:p-8 border border-[var(--border-color)] shadow-2xl">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="relative w-14 h-14 sm:w-16 sm:h-16 mb-3 drop-shadow-[0_0_16px_rgba(249,115,22,0.45)] animate-bounce-slow">
            <Image
              src="/Rudra logo.png"
              fill
              className="object-contain"
              alt="Rudra Logo"
              priority
            />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-wider bg-gradient-to-r from-[var(--text-primary)] via-[var(--text-secondary)] to-[var(--accent-color)] bg-clip-text text-transparent">
            {title}
          </h1>
          <p className="text-[11px] sm:text-xs text-[var(--text-muted)] mt-1 tracking-widest uppercase">
            {subtitle}
          </p>
        </div>

        {children}
      </div>
    </div>
  );
}
