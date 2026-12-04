"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AuthShell from "@frontend/components/auth/AuthShell";
import GoogleAuthButton from "@frontend/components/auth/GoogleAuthButton";
import PasswordField from "@frontend/components/auth/PasswordField";

function getPasswordStrength(password) {
  if (!password) return { score: 0, label: "", color: "bg-transparent" };

  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;

  if (score <= 2) return { score: 1, label: "Weak", color: "bg-red-500" };
  if (score === 3) return { score: 2, label: "Fair", color: "bg-amber-500" };
  if (score === 4) return { score: 3, label: "Good", color: "bg-emerald-500" };
  return { score: 4, label: "Strong", color: "bg-green-400" };
}

export default function RegisterView() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [errorField, setErrorField] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const router = useRouter();

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const clearError = () => {
    if (errorMessage) setErrorMessage("");
    if (errorField) setErrorField("");
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setErrorField("");
    setSuccessMessage("");

    const trimmedUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!trimmedUsername || !normalizedEmail || !password || !confirmPassword) {
      setErrorMessage("All fields are required.");
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,30}$/.test(trimmedUsername)) {
      setErrorField("username");
      setErrorMessage("Username must be 3–30 characters using letters, numbers, or underscores.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      setErrorField("email");
      setErrorMessage("Please enter a valid Gmail or email address.");
      return;
    }

    if (password.length < 8) {
      setErrorField("password");
      setErrorMessage("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorField("confirm");
      setErrorMessage("Passwords do not match.");
      return;
    }

    try {
      setIsLoading(true);
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: trimmedUsername,
          email: normalizedEmail,
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setSuccessMessage("Account created! Signing you in...");

        const loginRes = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: normalizedEmail, password }),
        });

        if (loginRes.ok) {
          window.dispatchEvent(new Event("auth-change"));
          setTimeout(() => router.push("/"), 1000);
        } else {
          setTimeout(() => router.push("/login?registered=true"), 1200);
        }
      } else {
        if (data.field) setErrorField(data.field);
        setErrorMessage(data.message || "Registration failed. Please check your details.");
      }
    } catch {
      setErrorMessage("Server connection error. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell title="CREATE ACCOUNT" subtitle="Join Rudra AI Assistant">
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 p-3.5 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs font-medium text-center animate-fade-in"
        >
          ⚠️ {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="mb-4 p-3.5 rounded-xl border border-green-500/25 bg-green-500/10 text-green-400 text-xs font-medium text-center animate-fade-in">
          ✅ {successMessage}
        </div>
      )}

      <GoogleAuthButton
        label="Continue with Google"
        mode="login"
        disabled={isLoading}
        onError={(msg) => {
          setSuccessMessage("");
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

      <form onSubmit={handleRegister} className="space-y-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="reg-username"
            className="block text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase"
          >
            Username
          </label>
          <input
            id="reg-username"
            type="text"
            autoComplete="username"
            autoFocus
            placeholder="alex_dev"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              clearError();
            }}
            disabled={isLoading}
            className={`neo-input w-full min-h-[46px] px-4 py-2.5 rounded-xl text-base sm:text-sm ${
              errorField === "username" ? "!border-red-500/60" : ""
            }`}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reg-email"
            className="block text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase"
          >
            Gmail / Email
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="you@gmail.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearError();
            }}
            disabled={isLoading}
            className={`neo-input w-full min-h-[46px] px-4 py-2.5 rounded-xl text-base sm:text-sm ${
              errorField === "email" ? "!border-red-500/60" : ""
            }`}
          />
        </div>

        <div className="space-y-1.5">
          <PasswordField
            id="reg-password"
            label="Password"
            placeholder="Minimum 8 characters"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              clearError();
            }}
            autoComplete="new-password"
            disabled={isLoading}
            hasError={errorField === "password"}
          />

          {/* Strength meter */}
          {password.length > 0 && (
            <div className="space-y-1 pt-0.5">
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className={`h-1 rounded-full transition-colors ${
                      strength.score >= level ? strength.color : "bg-white/10"
                    }`}
                  />
                ))}
              </div>
              <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                <span>Password strength: {strength.label}</span>
                <span>Min 8 chars</span>
              </div>
            </div>
          )}
        </div>

        <PasswordField
          id="reg-confirm"
          label="Confirm Password"
          placeholder="Retype your password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            clearError();
          }}
          autoComplete="new-password"
          disabled={isLoading}
          hasError={errorField === "confirm"}
        />

        <button
          type="submit"
          disabled={isLoading}
          className="neo-btn w-full min-h-[46px] py-3 mt-2 rounded-xl font-bold text-sm tracking-wider text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>CREATING ACCOUNT...</span>
            </>
          ) : (
            <span>REGISTER ACCOUNT</span>
          )}
        </button>
      </form>

      <div className="mt-5 text-center text-xs text-[var(--text-muted)]">
        Already have an account?{" "}
        <Link
          href="/login"
          className="text-[var(--accent-color)] font-semibold hover:underline"
        >
          Sign in here
        </Link>
      </div>
    </AuthShell>
  );
}
