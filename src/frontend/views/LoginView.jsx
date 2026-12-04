"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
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
      setInfoMessage("Account created. Sign in with your email or username below.");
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
      <AnimatePresence mode="wait">
        {errorMessage && (
          <motion.div
            key="login-error"
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mb-4 p-3 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs font-medium flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>{errorMessage}</span>
          </motion.div>
        )}

        {infoMessage && (
          <motion.div
            key="login-info"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mb-4 p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 text-xs font-medium flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>{infoMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <GoogleAuthButton
        label="Continue with Google"
        mode="login"
        disabled={isLoading}
        onError={(msg) => {
          setInfoMessage("");
          setErrorMessage(msg);
        }}
      />

      <div className="relative my-5 flex items-center">
        <div className="flex-grow border-t border-[var(--border-color)]" />
        <span className="px-3 text-xs text-[var(--text-muted)]">or continue with email</span>
        <div className="flex-grow border-t border-[var(--border-color)]" />
      </div>

      <form onSubmit={handleLogin} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-identifier"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Email or username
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
            className="neo-input w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-base sm:text-sm"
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

        <motion.button
          type="submit"
          whileTap={{ scale: 0.99 }}
          disabled={isLoading}
          className="neo-btn w-full min-h-[44px] py-2.5 rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed mt-2"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <span>Sign in to Rudra</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
            </>
          )}
        </motion.button>
      </form>

      <div className="mt-6 text-center text-xs text-[var(--text-muted)]">
        New to Rudra?{" "}
        <Link
          href="/register"
          className="text-[var(--accent-color)] font-medium hover:underline"
        >
          Create an account
        </Link>
      </div>
    </>
  );
}

export default function LoginView() {
  return (
    <AuthShell title="Welcome back to Rudra" subtitle="Sign in to continue your workspace and memory">
      <Suspense fallback={<div className="py-10 text-center text-xs text-[var(--text-muted)]">Loading...</div>}>
        <LoginFormContent />
      </Suspense>
    </AuthShell>
  );
}
