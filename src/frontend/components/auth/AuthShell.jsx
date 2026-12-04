"use client";

import Image from "next/image";
import { motion } from "motion/react";

/**
 * Shared mobile-first obsidian + amber glassmorphic container for Login & Register views.
 */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="futuristic-bg relative min-h-[100dvh] w-full overflow-y-auto px-4 py-8 sm:px-6 sm:py-12 flex flex-col items-center">
      {/* Subtle top ambient spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_65%_55%_at_50%_-10%,rgba(254,123,43,0.12),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 right-1/4 w-96 h-96 bg-indigo-500/[0.05] rounded-full blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 32 }}
        className="relative z-10 my-auto w-full max-w-[420px] rounded-2xl p-6 sm:p-8 bg-[var(--bg-surface)]/85 backdrop-blur-2xl border border-[var(--border-color)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_24px_64px_-16px_rgba(0,0,0,0.45)]"
      >
        <div className="flex flex-col items-center text-center mb-6">
          <div className="relative w-12 h-12 mb-3.5 rounded-2xl bg-[var(--bg-card)]/70 border border-[var(--border-color)] p-2 shadow-[0_0_24px_rgba(254,123,43,0.2)]">
            <div className="relative w-full h-full">
              <Image
                src="/Rudra logo.png"
                fill
                className="object-contain"
                alt="Rudra Logo"
                priority
              />
            </div>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
            {subtitle}
          </p>
        </div>

        {children}
      </motion.div>
    </div>
  );
}
