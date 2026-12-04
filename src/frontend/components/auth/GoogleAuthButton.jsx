"use client";

import { useState } from "react";

/**
 * Official Google SVG button with preflight configuration check.
 * Surfacing 503 inline prevents raw JSON screens if Google keys are not yet configured.
 */
export default function GoogleAuthButton({
  label = "Continue with Google",
  mode = "login",
  disabled = false,
  onError,
  className = "",
}) {
  const [checking, setChecking] = useState(false);

  const handleClick = async () => {
    if (disabled || checking) return;
    setChecking(true);
    onError?.("");

    try {
      const checkUrl = mode === "link" ? "/api/auth/google?check=1&mode=link" : "/api/auth/google?check=1";
      const res = await fetch(checkUrl, { cache: "no-store" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        onError?.(data.message || "Google Sign-In is currently unavailable.");
        setChecking(false);
        return;
      }

      window.location.href = mode === "link" ? "/api/auth/google?mode=link" : "/api/auth/google";
    } catch {
      onError?.("Could not reach the authentication server. Please try again.");
      setChecking(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || checking}
      className={`w-full min-h-[46px] px-4 py-3 rounded-xl border border-[var(--border-color)] bg-white/[0.04] hover:bg-white/[0.08] hover:border-[var(--accent-color)]/40 text-[var(--text-primary)] font-semibold text-sm flex items-center justify-center gap-3 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {checking ? (
        <svg className="animate-spin h-4 w-4 text-[var(--accent-color)]" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      ) : (
        <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
          />
        </svg>
      )}
      <span>{checking ? "Connecting to Google..." : label}</span>
    </button>
  );
}
