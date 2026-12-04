"use client";

import { Suspense, useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  Brain,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Pencil,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import GoogleAuthButton from "@frontend/components/auth/GoogleAuthButton";
import UserAvatar from "@frontend/components/auth/UserAvatar";

const PROFILE_QUERY_MESSAGES = {
  google_already_linked: "That Google account is already linked to another Rudra account.",
  google_link_failed: "Could not link your Google account. Please try again.",
};

const SPRING_TRANSITION = { type: "spring", stiffness: 420, damping: 32 };

const MEMORY_TYPE_STYLES = {
  name: "bg-orange-500/12 border-orange-500/25 text-orange-400",
  goal: "bg-emerald-500/12 border-emerald-500/25 text-emerald-400",
  interest: "bg-cyan-500/12 border-cyan-500/25 text-cyan-300",
  topic: "bg-indigo-500/12 border-indigo-500/25 text-indigo-300",
  preference: "bg-amber-500/12 border-amber-500/25 text-amber-300",
  fact: "bg-sky-500/12 border-sky-500/25 text-sky-300",
};

function getMemoryBadgeStyle(type) {
  const key = String(type || "").toLowerCase().trim();
  return MEMORY_TYPE_STYLES[key] || "bg-white/[0.06] border-[var(--border-color)] text-[var(--text-secondary)]";
}

function formatMemoryTimestamp(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function ProfileContent() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);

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
      setAccountMessage("Google account linked successfully.");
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
      <div className="futuristic-bg min-h-[100dvh] w-full flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 select-none">
          <Loader2 className="w-7 h-7 text-[var(--accent-color)] animate-spin" strokeWidth={1.75} />
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Loading profile & memory vault...
          </p>
        </div>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="futuristic-bg min-h-[100dvh] w-full flex flex-col items-center justify-center text-center p-6">
        <div className="max-w-md w-full p-7 rounded-2xl border border-red-500/25 bg-[var(--bg-surface)]/85 backdrop-blur-xl shadow-2xl space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-primary)]">Profile unavailable</h1>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed mt-1">
              {error || "We could not find your user details in the system database."}
            </p>
          </div>
          <Link
            href="/"
            className="neo-btn px-5 py-2.5 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Back to chat</span>
          </Link>
        </div>
      </div>
    );
  }

  const formattedDate = user.joinedAt
    ? new Date(user.joinedAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Recently";

  const authLabel =
    user.authProvider === "both"
      ? "Google & Password"
      : user.authProvider === "google"
      ? "Google OAuth"
      : "Email & Password";

  return (
    <div className="futuristic-bg relative min-h-[100dvh] w-full overflow-y-auto pb-20">
      {/* Subtle top ambient spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,rgba(254,123,43,0.10),transparent_70%)]"
      />

      {/* Sticky Frosted Header */}
      <header className="fixed w-full top-0 z-30 h-14 px-4 sm:px-6 border-b border-[var(--border-color)] backdrop-blur-xl bg-[var(--bg-header)]">
        <div className="max-w-4xl mx-auto h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)]/70 border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Back to chat</span>
            </Link>

            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span>Workspace</span>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" strokeWidth={1.75} />
              <span className="font-medium text-[var(--text-primary)]">Profile & Memory</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card)]/70 border border-[var(--border-color)] hover:border-[var(--accent-color)]/50 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Settings className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Settings</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/20 bg-red-500/10 text-xs font-medium text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">{isLoggingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {/* Editorial Identity Header */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_TRANSITION}
          className="rounded-2xl overflow-hidden bg-[var(--bg-surface)]/80 backdrop-blur-xl border border-[var(--border-color)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]"
        >
          {/* Ambient Mesh Banner */}
          <div className="h-24 sm:h-28 w-full bg-[radial-gradient(ellipse_80%_90%_at_15%_20%,rgba(254,123,43,0.22),transparent_60%),radial-gradient(ellipse_70%_80%_at_85%_30%,rgba(34,211,238,0.14),transparent_60%)] border-b border-[var(--border-color)]" />

          <div className="px-5 sm:px-7 pb-6 -mt-10 sm:-mt-11">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-end gap-4 min-w-0">
                <div className="relative shrink-0 rounded-full p-1 bg-[var(--bg-surface)] border border-[var(--border-color)] shadow-xl">
                  <UserAvatar
                    user={user}
                    sizeClass="w-18 h-18 sm:w-20 sm:h-20 text-2xl"
                    roundedClass="rounded-full"
                  />
                  {user.googleLinked && (
                    <span
                      title="Verified Google link"
                      className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-[var(--bg-surface)]"
                    />
                  )}
                </div>

                <div className="min-w-0 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)] truncate">
                      {user.username}
                    </h1>
                    {user.googleLinked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-[11px] font-medium text-emerald-400">
                        <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
                        <span>Verified Gmail</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-[var(--text-muted)]">
                    {user.email && (
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        <span className="truncate">{user.email}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <CalendarDays className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span>Member since {formattedDate}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Inline Stat Pills */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-5 border-t border-[var(--border-color)]">
              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)]/45 border border-[var(--border-color)]">
                <div className="w-8 h-8 rounded-lg bg-orange-500/12 text-[var(--accent-color)] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--text-muted)]">Conversations</div>
                  <div className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                    {user.totalConversations ?? 0}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)]/45 border border-[var(--border-color)]">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/12 text-cyan-300 flex items-center justify-center shrink-0">
                  <Brain className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--text-muted)]">Stored memories</div>
                  <div className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                    {memoriesLoading ? "—" : memories.length}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)]/45 border border-[var(--border-color)]">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/12 text-indigo-300 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--text-muted)]">Sign-in method</div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    {authLabel}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Connected Accounts Row */}
        <section className="rounded-2xl p-5 sm:p-6 bg-[var(--bg-surface)]/80 backdrop-blur-xl border border-[var(--border-color)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] space-y-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
              Connected accounts
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Manage external identity providers linked to your Rudra profile.
            </p>
          </div>

          <AnimatePresence>
            {accountMessage && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 text-xs font-medium flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{accountMessage}</span>
              </motion.div>
            )}
            {accountError && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                role="alert"
                className="p-3 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs font-medium flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{accountError}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-[var(--bg-card)]/45 border border-[var(--border-color)]">
            <div className="flex items-center gap-3.5 min-w-0">
              {/* Official Google Multi-Color Mark */}
              <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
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
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-[var(--text-primary)]">Google Account</span>
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                      user.googleLinked ? "text-emerald-400" : "text-[var(--text-muted)]"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        user.googleLinked ? "bg-emerald-400" : "bg-zinc-500"
                      }`}
                    />
                    {user.googleLinked ? "Connected" : "Not linked"}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  {user.googleLinked
                    ? user.email || "Google OAuth sign-in is active on this account."
                    : "Link Gmail for fast one-tap sign-in alongside your username."}
                </p>
              </div>
            </div>

            <div className="shrink-0 sm:w-auto w-full">
              {user.googleLinked ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleUnlinkGoogle}
                  disabled={isUnlinking}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-500/25 bg-red-500/10 text-xs font-medium text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isUnlinking ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Unlink className="w-3.5 h-3.5" strokeWidth={1.75} />
                  )}
                  <span>{isUnlinking ? "Unlinking..." : "Unlink Google"}</span>
                </motion.button>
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
          </div>
        </section>

        {/* What Rudra Remembers: Memory Vault */}
        <section className="rounded-2xl p-5 sm:p-6 bg-[var(--bg-surface)]/80 backdrop-blur-xl border border-[var(--border-color)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-[var(--accent-color)]" strokeWidth={1.75} />
                <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                  What Rudra remembers
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)] text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
                  {memories.length}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Facts, preferences, and goals learned across your conversations. Edit or delete any item at any time.
              </p>
            </div>

            {memories.length > 0 && (
              <div className="shrink-0">
                {confirmClearAll ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={clearAllMemories}
                      disabled={isClearingAll}
                      className="px-3 py-1.5 rounded-xl bg-red-500/20 border border-red-500/40 text-xs font-medium text-red-300 hover:bg-red-500/30 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isClearingAll ? "Clearing..." : "Confirm clear all"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      disabled={isClearingAll}
                      className="px-3 py-1.5 rounded-xl bg-white/[0.05] border border-[var(--border-color)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/20 bg-red-500/10 text-xs font-medium text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Clear all</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <AnimatePresence>
            {memoriesError && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                role="alert"
                className="p-3 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs font-medium flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{memoriesError}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {memoriesLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-16 rounded-xl bg-[var(--bg-card)]/40 border border-[var(--border-color)] skeleton-loading"
                />
              ))}
            </div>
          ) : memories.length === 0 ? (
            <div className="rounded-xl p-8 text-center border border-dashed border-[var(--border-color)] bg-[var(--bg-card)]/25 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-[var(--border-color)] flex items-center justify-center mx-auto text-[var(--text-muted)]">
                <Brain className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <p className="text-sm font-medium text-[var(--text-primary)]">No saved memories yet</p>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                Share your goals, tech stack, or preferences while chatting and Rudra will remember helpful context here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <AnimatePresence initial={false}>
                {memories.map((memory) => {
                  const isEditing = editingId === memory.id;
                  const isBusy = busyMemoryId === memory.id;
                  const dateText = formatMemoryTimestamp(memory.updated_at || memory.created_at);

                  return (
                    <motion.div
                      key={memory.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={SPRING_TRANSITION}
                      className="rounded-xl p-3.5 sm:p-4 bg-[var(--bg-card)]/45 border border-[var(--border-color)] hover:border-white/15 transition-colors"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <textarea
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                            maxLength={500}
                            rows={2}
                            disabled={isBusy}
                            autoFocus
                            className="neo-input w-full px-3 py-2 rounded-xl text-sm resize-none"
                            aria-label="Edit memory content"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                              {editingContent.length}/500
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={cancelEditMemory}
                                disabled={isBusy}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-color)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                                <span>Cancel</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => saveEditMemory(memory.id)}
                                disabled={isBusy}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--accent-color)] text-white text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                                ) : (
                                  <Check className="w-3.5 h-3.5" strokeWidth={2} />
                                )}
                                <span>Save</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[11px] font-medium capitalize ${getMemoryBadgeStyle(
                                  memory.memory_type
                                )}`}
                              >
                                {memory.memory_type || "memory"}
                              </span>
                              {dateText && (
                                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                  {dateText}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-[var(--text-primary)] leading-relaxed break-words">
                              {memory.content}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditMemory(memory)}
                              disabled={isBusy}
                              title="Edit memory"
                              aria-label="Edit memory"
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-40"
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSingleMemory(memory.id)}
                              disabled={isBusy}
                              title="Delete memory"
                              aria-label="Delete memory"
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-40"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function ProfileView() {
  return (
    <Suspense
      fallback={
        <div className="futuristic-bg min-h-[100dvh] w-full flex items-center justify-center p-6">
          <Loader2 className="w-7 h-7 text-[var(--accent-color)] animate-spin" strokeWidth={1.75} />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
