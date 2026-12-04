"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import AiVoiceSettings from "@frontend/components/settings/AiVoiceSettings";
import GoogleAuthButton from "@frontend/components/auth/GoogleAuthButton";

const PROFILE_QUERY_MESSAGES = {
  google_already_linked: "That Google account is already linked to another Rudra account.",
  google_link_failed: "Could not link your Google account. Please try again.",
};

function ProfileContent() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Connected accounts state
  const [accountMessage, setAccountMessage] = useState("");
  const [accountError, setAccountError] = useState("");
  const [isUnlinking, setIsUnlinking] = useState(false);

  // Memory management state
  const [memories, setMemories] = useState([]);
  const [memoriesLoading, setMemoriesLoading] = useState(true);
  const [memoriesError, setMemoriesError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingContent, setEditingContent] = useState("");
  const [busyMemoryId, setBusyMemoryId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get("linked") === "google") {
      setAccountMessage("Google account linked successfully!");
    }
    const errParam = searchParams.get("error");
    if (errParam && PROFILE_QUERY_MESSAGES[errParam]) {
      setAccountError(PROFILE_QUERY_MESSAGES[errParam]);
    }
  }, [searchParams]);

  const fetchMemories = useCallback(async () => {
    try {
      setMemoriesLoading(true);
      setMemoriesError("");
      const res = await fetch("/api/memories");
      if (res.ok) {
        const data = await res.json();
        setMemories(Array.isArray(data.memories) ? data.memories : []);
      } else if (res.status !== 401) {
        const errData = await res.json().catch(() => ({}));
        setMemoriesError(errData.message || "Failed to load memories.");
      }
    } catch (err) {
      console.error("Memories load error:", err);
      setMemoriesError("Failed to load memories.");
    } finally {
      setMemoriesLoading(false);
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");

      if (res.ok) {
        const data = await res.json();
        setUser(data);
        setAvatarFailed(false);
        fetchMemories();
      } else if (res.status === 401) {
        router.push("/login");
      } else {
        setError("Failed to load user profile metrics.");
      }
    } catch (err) {
      console.error("Profile load error:", err);
      setError("Server connection failure. Please reload.");
    } finally {
      setLoading(false);
    }
  }, [router, fetchMemories]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    try {
      setIsLoggingOut(true);
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      console.error("Logout error:", err);
    } finally {
      setIsLoggingOut(false);
    }
    window.dispatchEvent(new Event("auth-change"));
    router.push("/login");
  };

  const handleUnlinkGoogle = async () => {
    if (isUnlinking) return;
    setAccountError("");
    setAccountMessage("");
    try {
      setIsUnlinking(true);
      const res = await fetch("/api/auth/google/unlink", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAccountError(data.message || "Could not unlink Google account.");
        return;
      }
      setAccountMessage(data.message || "Google account unlinked.");
      await fetchProfile();
    } catch {
      setAccountError("Server error while unlinking Google account.");
    } finally {
      setIsUnlinking(false);
    }
  };

  const startEditMemory = (memory) => {
    setMemoriesError("");
    setEditingId(memory.id);
    setEditingContent(memory.content);
  };

  const cancelEditMemory = () => {
    setEditingId(null);
    setEditingContent("");
  };

  const saveEditMemory = async (id) => {
    const trimmed = editingContent.trim();
    if (!trimmed) {
      setMemoriesError("Memory content cannot be empty.");
      return;
    }
    if (trimmed.length > 500) {
      setMemoriesError("Memory content must be 500 characters or less.");
      return;
    }

    try {
      setMemoriesError("");
      setBusyMemoryId(id);
      const res = await fetch("/api/memories", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, content: trimmed }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to update memory.");
      }

      setMemories((prev) => prev.map((m) => (m.id === id ? data.memory : m)));
      setEditingId(null);
      setEditingContent("");
    } catch (err) {
      setMemoriesError(err.message || "Failed to update memory.");
    } finally {
      setBusyMemoryId(null);
    }
  };

  const deleteSingleMemory = async (id) => {
    try {
      setMemoriesError("");
      setBusyMemoryId(id);
      const res = await fetch(`/api/memories?id=${id}`, { method: "DELETE" });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to delete memory.");
      }

      setMemories((prev) => prev.filter((m) => m.id !== id));
      if (editingId === id) cancelEditMemory();
    } catch (err) {
      setMemoriesError(err.message || "Failed to delete memory.");
    } finally {
      setBusyMemoryId(null);
    }
  };

  const clearAllMemories = async () => {
    try {
      setMemoriesError("");
      setIsClearingAll(true);
      const res = await fetch("/api/memories?all=true", { method: "DELETE" });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to clear memories.");
      }

      setMemories([]);
      setConfirmClearAll(false);
      cancelEditMemory();
    } catch (err) {
      setMemoriesError(err.message || "Failed to clear memories.");
    } finally {
      setIsClearingAll(false);
    }
  };

  if (loading) {
    return (
      <div className="h-[100dvh] w-screen relative flex items-center justify-center futuristic-bg bg-[var(--bg-main)]">
        <div className="flex flex-col items-center gap-4 select-none">
          <svg className="animate-spin h-10 w-10 text-[var(--accent-color)]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <p className="text-sm font-semibold tracking-widest text-[var(--text-muted)] uppercase animate-pulse">
            Loading Dashboard...
          </p>
        </div>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="h-[100dvh] w-screen relative flex flex-col items-center justify-center futuristic-bg bg-[var(--bg-main)] text-center p-6">
        <div className="glass-card max-w-md w-full p-8 rounded-3xl border border-red-500/20 bg-red-500/5">
          <div className="text-4xl mb-4">⚠️</div>
          <h3 className="text-xl font-bold text-red-400 mb-2">Profile Error</h3>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed mb-6">
            {error || "We could not find your user details in the system database."}
          </p>
          <Link href="/" className="neo-btn px-6 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider block text-center">
            Back to Chat
          </Link>
        </div>
      </div>
    );
  }

  const formattedDate = new Date(user.joinedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const initialLetter = user.username.charAt(0).toUpperCase();
  const providerLabel =
    user.authProvider === "both"
      ? "Email + Google"
      : user.authProvider === "google"
      ? "Google Account"
      : "Email & Password";

  return (
    <div className="h-[100dvh] w-screen relative overflow-hidden futuristic-bg bg-[var(--bg-main)] p-4 sm:p-10 flex items-center justify-center">
      {/* Shifting radial lighting elements */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-orange-600/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="glass-card max-w-3xl w-full rounded-3xl p-5 sm:p-8 z-10 border border-[var(--border-color)] bg-[var(--bg-card)]/50 backdrop-blur-xl transition-all duration-300 shadow-2xl overflow-y-auto max-h-[92dvh] scrollbar-thin">

        {/* Back to Chat header button */}
        <div className="flex justify-between items-center mb-6 sm:mb-8">
          <Link
            href="/"
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
          >
            <span>←</span> Back to Chat
          </Link>
          <div className="relative w-8 h-8 drop-shadow-[0_0_8px_var(--accent-glow)]">
            <Image
              src="/Rudra logo.png"
              fill
              className="object-contain"
              alt="Rudra"
            />
          </div>
        </div>

        {/* Main Hero Header */}
        <div className="flex flex-col sm:flex-row items-center gap-5 pb-6 border-b border-[var(--border-color)] mb-6 select-none">
          {user.avatarUrl && !avatarFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatarUrl}
              alt={`${user.username} avatar`}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-20 h-20 rounded-2xl object-cover border border-[var(--accent-color)]/40 shadow-xl shadow-[var(--accent-glow)] shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-3xl font-black bg-gradient-to-tr from-[var(--accent-color)] to-orange-400 text-white shadow-xl shadow-[var(--accent-glow)] shrink-0">
              {initialLetter}
            </div>
          )}
          <div className="text-center sm:text-left min-w-0">
            <h2 className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-[var(--text-primary)] to-[var(--text-secondary)] bg-clip-text text-transparent truncate">
              {user.username}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--accent-color)] font-semibold mt-1">
              {user.email || "No email linked"}
            </p>
            <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--accent-color)]/15 border border-[var(--accent-color)]/30 text-[var(--accent-color)]">
              {providerLabel}
            </span>
          </div>
        </div>

        {/* Profile Grid metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6 select-none">
          {/* User Metadata */}
          <div className="glass-card p-5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 space-y-4">
            <div className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
              Account Information
            </div>

            <div className="space-y-3 text-xs sm:text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)] shrink-0">Email</span>
                <span className="font-semibold text-[var(--text-primary)] truncate">
                  {user.email || "Not set"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">User ID</span>
                <span className="font-mono text-gray-500">#{user.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Joined Date</span>
                <span className="font-semibold text-[var(--text-primary)]">{formattedDate}</span>
              </div>
            </div>
          </div>

          {/* Stats Metrics */}
          <div className="glass-card p-5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 space-y-4 flex flex-col justify-between">
            <div className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
              Rudra AI Metrics
            </div>

            <div className="grid grid-cols-2 gap-4 py-2">
              <div className="text-center p-3 rounded-xl bg-black/10">
                <div className="text-2xl font-black text-[var(--accent-color)]">{user.totalConversations}</div>
                <div className="text-[9px] sm:text-[10px] font-bold text-[var(--text-muted)] uppercase mt-1">
                  Total Chats
                </div>
              </div>
              <div className="text-center p-3 rounded-xl bg-black/10">
                <div className="text-2xl font-black text-green-500">{memoriesLoading ? "…" : memories.length}</div>
                <div className="text-[9px] sm:text-[10px] font-bold text-[var(--text-muted)] uppercase mt-1">
                  Stored Memories
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Connected Accounts Card */}
        <div className="glass-card p-5 sm:p-6 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 mb-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                Connected Accounts
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {user.googleLinked
                  ? "Your Google account is linked for one-tap sign-in."
                  : "Link your Google account to sign in with Gmail alongside your password."}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider self-start sm:self-auto ${
                user.googleLinked
                  ? "bg-green-500/15 border border-green-500/30 text-green-400"
                  : "bg-white/5 border border-[var(--border-color)] text-[var(--text-muted)]"
              }`}
            >
              {user.googleLinked ? "Google Connected" : "Not Connected"}
            </span>
          </div>

          {accountMessage && (
            <div className="p-3 rounded-xl border border-green-500/25 bg-green-500/10 text-green-400 text-xs">
              ✅ {accountMessage}
            </div>
          )}

          {accountError && (
            <div className="p-3 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs flex items-center justify-between gap-2">
              <span>⚠️ {accountError}</span>
              <button
                onClick={() => setAccountError("")}
                className="font-bold opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Dismiss account error"
              >
                ✕
              </button>
            </div>
          )}

          {user.googleLinked ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="text-xs text-[var(--text-secondary)]">
                Linked email: <span className="font-semibold text-[var(--text-primary)]">{user.email || "Verified Google Account"}</span>
                {user.authProvider === "google" && (
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Signed up with Google-only access. Set a local password before unlinking.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleUnlinkGoogle}
                disabled={isUnlinking}
                className="px-4 py-2.5 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs font-semibold hover:bg-red-500/20 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isUnlinking ? "Unlinking..." : "Unlink Google Account"}
              </button>
            </div>
          ) : (
            <GoogleAuthButton
              label="Link Google Account"
              mode="link"
              onError={(msg) => {
                setAccountMessage("");
                setAccountError(msg);
              }}
            />
          )}
        </div>

        {/* AI & Voice Preferences */}
        <AiVoiceSettings variant="panel" />

        {/* Memory Management Card */}
        <div className="glass-card p-5 sm:p-6 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 mb-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                What Rudra Remembers
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Inspect, edit, or remove facts Rudra uses to personalize your responses.
              </p>
            </div>

            {memories.length > 0 && (
              confirmClearAll ? (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-red-400 font-semibold">Clear all?</span>
                  <button
                    onClick={clearAllMemories}
                    disabled={isClearingAll}
                    className="px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold hover:bg-red-500/30 cursor-pointer disabled:opacity-50"
                  >
                    {isClearingAll ? "Clearing..." : "Confirm"}
                  </button>
                  <button
                    onClick={() => setConfirmClearAll(false)}
                    disabled={isClearingAll}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] text-[var(--text-muted)] text-xs font-semibold hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmClearAll(true)}
                  className="px-3 py-1.5 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs font-semibold hover:bg-red-500/20 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  Clear All Memories
                </button>
              )
            )}
          </div>

          {memoriesError && (
            <div className="p-3 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 text-xs flex items-center justify-between gap-2">
              <span>⚠️ {memoriesError}</span>
              <button
                onClick={() => setMemoriesError("")}
                className="font-bold opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Dismiss memory error"
              >
                ✕
              </button>
            </div>
          )}

          {memoriesLoading ? (
            <div className="space-y-3 py-2">
              <div className="h-14 w-full skeleton-loading"></div>
              <div className="h-14 w-full skeleton-loading"></div>
            </div>
          ) : memories.length === 0 ? (
            <div className="text-center py-6 text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-color)] rounded-xl">
              No saved memories yet. Share your name, goals, interests, or preferences in chat to build memory.
            </div>
          ) : (
            <div className="space-y-3">
              {memories.map((memory) => {
                const isEditing = editingId === memory.id;
                const isBusy = busyMemoryId === memory.id;
                const updatedLabel = memory.updated_at
                  ? new Date(memory.updated_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "";

                return (
                  <div
                    key={memory.id}
                    className="p-3.5 rounded-xl border border-[var(--border-color)] bg-black/15 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[var(--accent-color)]/15 border border-[var(--accent-color)]/30 text-[var(--accent-color)] text-[10px] font-bold uppercase tracking-wider">
                          {memory.memory_type}
                        </span>
                        {updatedLabel && (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            Updated {updatedLabel}
                          </span>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => startEditMemory(memory)}
                            disabled={isBusy}
                            className="px-2.5 py-1 rounded-lg border border-[var(--border-color)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 cursor-pointer disabled:opacity-40"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => deleteSingleMemory(memory.id)}
                            disabled={isBusy}
                            className="px-2.5 py-1 rounded-lg border border-red-500/20 text-[11px] font-semibold text-red-400 hover:bg-red-500/10 cursor-pointer disabled:opacity-40"
                          >
                            {isBusy ? "..." : "Delete"}
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          disabled={isBusy}
                          className="neo-input w-full px-3 py-2 rounded-xl text-xs resize-none"
                          aria-label={`Edit ${memory.memory_type} memory`}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {editingContent.trim().length}/500
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={cancelEditMemory}
                              disabled={isBusy}
                              className="px-3 py-1 rounded-lg border border-[var(--border-color)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => saveEditMemory(memory.id)}
                              disabled={isBusy}
                              className="neo-btn px-3 py-1 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
                            >
                              {isBusy ? "Saving..." : "Save"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed break-words">
                        {memory.content}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Account Actions */}
        <div className="flex flex-col sm:flex-row gap-4 justify-end border-t border-[var(--border-color)] pt-6">
          <button
            onClick={handleLogout}
            disabled={isLoggingOut}
            className={`glass-card border border-[var(--border-color)] hover:bg-red-500/10 hover:border-red-500/30 text-red-400 font-semibold px-6 py-3 rounded-xl text-xs uppercase tracking-widest transition-all duration-300 text-center ${isLoggingOut ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
          >
            {isLoggingOut ? "Signing Out..." : "Sign Out Account"}
          </button>
          <Link
            href="/"
            className="neo-btn text-white font-semibold px-8 py-3 rounded-xl text-xs uppercase tracking-widest text-center transition-all duration-300 block cursor-pointer"
          >
            Return to Chat Space
          </Link>
        </div>

      </div>
    </div>
  );
}

export default function ProfileView() {
  return (
    <Suspense
      fallback={
        <div className="h-[100dvh] w-screen flex items-center justify-center futuristic-bg bg-[var(--bg-main)] text-xs text-[var(--text-muted)] uppercase tracking-widest">
          Loading Profile...
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
