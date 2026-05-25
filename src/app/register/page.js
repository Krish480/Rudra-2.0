"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const router = useRouter();

  const handleRegister = async (e) => {
    e.preventDefault();
    setValidationError("");
    setSuccessMessage("");

    // Fields validation
    if (!username.trim() || !password || !confirmPassword) {
      setValidationError("All fields are required.");
      return;
    }

    if (username.trim().length < 3) {
      setValidationError("Username must be at least 3 characters long.");
      return;
    }

    if (password.length < 6) {
      setValidationError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setValidationError("Passwords do not match.");
      return;
    }

    try {
      setIsLoading(true);
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ username: username.trim(), password })
      });

      const data = await res.json();

      if (res.ok) {
        setSuccessMessage("Account created successfully! Logging you in...");
        
        // Auto-login the user immediately for seamless UX
        const loginRes = await fetch("/api/auth/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ username: username.trim(), password })
        });
        
        const loginData = await loginRes.json();
        
        if (loginRes.ok) {
          localStorage.setItem("token", loginData.token);
          setTimeout(() => {
            router.push("/");
          }, 1500);
        } else {
          setTimeout(() => {
            router.push("/login?registered=true");
          }, 1500);
        }
      } else {
        setValidationError(data.message || "Registration failed. Try a different username.");
      }
    } catch (err) {
      console.error(err);
      setValidationError("Server connection error. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="futuristic-bg min-h-screen flex items-center justify-center p-6 select-none">
      
      {/* Decorative Shifting Circles */}
      <div className="absolute top-1/4 left-1/3 w-64 h-64 bg-orange-600/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/3 w-72 h-72 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="glass-card w-full max-w-md rounded-3xl p-8 z-10 transition-all duration-300">
        
        {/* Header (Logo & Brand) */}
        <div className="flex flex-col items-center mb-6">
          <div className="relative w-16 h-16 mb-3 drop-shadow-[0_0_15px_rgba(249,115,22,0.4)] animate-bounce-slow">
            <Image
              src="/Rudra logo.png"
              fill
              className="object-contain"
              alt="Rudra Logo"
              priority
            />
          </div>
          <h1 className="text-3xl font-extrabold tracking-wider bg-gradient-to-r from-[var(--text-primary)] via-[var(--text-secondary)] to-orange-500 bg-clip-text text-transparent">
            CREATE ACCOUNT
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1 tracking-widest uppercase">
            Join Rudra AI Assistant
          </p>
        </div>

        {/* Validation Errors */}
        {validationError && (
          <div className="mb-4 p-4 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 text-xs font-medium text-center animate-fade-in">
            ⚠️ {validationError}
          </div>
        )}

        {/* Success Message */}
        {successMessage && (
          <div className="mb-4 p-4 rounded-xl border border-green-500/20 bg-green-500/10 text-green-400 text-xs font-medium text-center animate-fade-in">
            ✅ {successMessage}
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          {/* Username Input */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Username
            </label>
            <input
              type="text"
              autoComplete="username"
              className="neo-input w-full px-4 py-2.5 rounded-xl text-sm focus:outline-none transition-all duration-300 bg-[var(--bg-input)] text-[var(--text-primary)] border-[var(--border-color)]"
              placeholder="Pick a unique username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (validationError) setValidationError("");
              }}
              disabled={isLoading}
            />
          </div>

          {/* Password Input */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="neo-input w-full pl-4 pr-12 py-2.5 rounded-xl text-sm focus:outline-none transition-all duration-300 bg-[var(--bg-input)] text-[var(--text-primary)] border-[var(--border-color)]"
                placeholder="Choose a strong password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (validationError) setValidationError("");
                }}
                disabled={isLoading}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                disabled={isLoading}
              >
                {showPassword ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Confirm Password Input */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Confirm Password
            </label>
            <div className="relative">
              <input
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                className="neo-input w-full pl-4 pr-12 py-2.5 rounded-xl text-sm focus:outline-none transition-all duration-300 bg-[var(--bg-input)] text-[var(--text-primary)] border-[var(--border-color)]"
                placeholder="Retype your password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (validationError) setValidationError("");
                }}
                disabled={isLoading}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                disabled={isLoading}
              >
                {showConfirmPassword ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="neo-btn w-full py-3.5 mt-2 rounded-xl font-bold text-sm tracking-wider text-white flex items-center justify-center gap-2 cursor-pointer select-none"
          >
            {isLoading ? (
              <>
                <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>CREATING ACCOUNT...</span>
              </>
            ) : (
              <span>REGISTER ACCOUNT</span>
            )}
          </button>
        </form>

        {/* Footer Redirect */}
        <div className="mt-6 text-center text-xs text-[var(--text-muted)]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="text-[var(--accent-color)] font-semibold hover:underline transition-all duration-300"
          >
            Sign in here
          </Link>
        </div>

      </div>
    </div>
  );
}
