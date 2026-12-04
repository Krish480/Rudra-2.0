"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import AuthShell from "@frontend/components/auth/AuthShell";
import GoogleAuthButton from "@frontend/components/auth/GoogleAuthButton";
import PasswordField from "@frontend/components/auth/PasswordField";

const QUERY_ERRORS = {
  google_auth_failed: "Google Sign-In could not be completed. Please try again or use your email and password.",
  auth_required: "Please sign in to link your Google account.",
};

function LoginFormContent() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const errParam = searchParams.get("error");
    if (errParam && QUERY_ERRORS[errParam]) {
      setErrorMessage(QUERY_ERRORS[errParam]);
    }
    if (searchParams.get("registered") === "true") {
      setInfoMessage("Account created! Sign in with your email or username below.");
    }
  }, [searchParams]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setInfoMessage("");

    if (!identifier.trim() || !password) {
      setErrorMessage("Please enter your email or username and password.");
      return;
    }

    try {
      setIsLoading(true);
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        window.dispatchEvent(new Event("auth-change"));
        router.push("/");
      } else {
        setErrorMessage(data.message || "Invalid credentials. Please try again.");
      }
    } catch {
      setErrorMessage("Server connection error. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {errorMessage && (
        <div
          role="alert"
          className="mb-5 p-3.5 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs font-medium text-center animate-fade-in"
        >
          ⚠️ {errorMessage}
        </div>
      )}

      {infoMessage && (
        <div className="mb-5 p-3.5 rounded-xl border border-green-500/25 bg-green-500/10 text-green-400 text-xs font-medium text-center animate-fade-in">
          ✅ {infoMessage}
        </div>
      )}

      <GoogleAuthButton
        label="Continue with Google"
        mode="login"
        disabled={isLoading}
        onError={(msg) => {
          setInfoMessage("");
          setErrorMessage(msg);
        }}
      />

      {/* Divider */}
      <div className="relative my-5 flex items-center">
        <div className="flex-grow border-t border-[var(--border-color)]" />
        <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          or continue with email
        </span>
        <div className="flex-grow border-t border-[var(--border-color)]" />
      </div>

      <form onSubmit={handleLogin} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-identifier"
            className="block text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase"
          >
            Email or Username
          </label>
          <input
            id="login-identifier"
            type="text"
            autoComplete="username"
            autoFocus
            placeholder="you@gmail.com or username"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (errorMessage) setErrorMessage("");
            }}
            disabled={isLoading}
            className="neo-input w-full min-h-[46px] px-4 py-2.5 rounded-xl text-base sm:text-sm"
          />
        </div>

        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errorMessage) setErrorMessage("");
          }}
          autoComplete="current-password"
          disabled={isLoading}
        />

        <button
          type="submit"
          disabled={isLoading}
          className="neo-btn w-full min-h-[46px] py-3 rounded-xl font-bold text-sm tracking-wider text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed mt-2"
        >
          {isLoading ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>SIGNING IN...</span>
            </>
          ) : (
            <span>SIGN IN TO RUDRA</span>
          )}
        </button>
      </form>

      <div className="mt-6 text-center text-xs text-[var(--text-muted)]">
        New to Rudra AI?{" "}
        <Link
          href="/register"
          className="text-[var(--accent-color)] font-semibold hover:underline"
        >
          Create an account
        </Link>
      </div>
    </>
  );
}

export default function LoginView() {
  return (
    <AuthShell title="RUDRA AI" subtitle="Empowering Human Intelligence">
      <Suspense fallback={<div className="py-10 text-center text-xs text-[var(--text-muted)]">Loading...</div>}>
        <LoginFormContent />
      </Suspense>
    </AuthShell>
  );
}
