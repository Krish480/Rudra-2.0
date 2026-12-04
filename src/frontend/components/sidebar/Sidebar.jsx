"use client";

import { useState, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import {
  Check,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  User,
  X,
} from "lucide-react";
import UserAvatar from "../auth/UserAvatar";

export default function Sidebar({
  sidebarOpen,
  setSidebarOpen,
  user = null,
  conversations = [],
  activeConversation,
  createNewChat,
  loadConversation,
  renameConversation,
  deleteConversation,
  isCreatingChat,
}) {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Search, rename & delete states
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  const touchStartXRef = useRef(null);
  const router = useRouter();

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) =>
      (conv.title || "New Chat").toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

  const closeOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    if (touchStartXRef.current - endX > 60) {
      setSidebarOpen(false);
    }
    touchStartXRef.current = null;
  };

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

  const startRename = (e, conv) => {
    e.stopPropagation();
    setActionError("");
    setConfirmDeleteId(null);
    setEditingId(conv.id);
    setEditingTitle(conv.title || "New Chat");
  };

  const cancelRename = (e) => {
    if (e) e.stopPropagation();
    setEditingId(null);
    setEditingTitle("");
  };

  const saveRename = async (e, id) => {
    if (e) e.stopPropagation();
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setActionError("Title cannot be empty.");
      return;
    }
    if (trimmed.length > 100) {
      setActionError("Title must be 100 characters or less.");
      return;
    }

    try {
      setActionError("");
      setBusyId(id);
      await renameConversation?.(id, trimmed);
      setEditingId(null);
      setEditingTitle("");
    } catch (err) {
      setActionError(err.message || "Failed to rename conversation.");
    } finally {
      setBusyId(null);
    }
  };

  const requestDelete = (e, id) => {
    e.stopPropagation();
    setActionError("");
    setEditingId(null);
    setConfirmDeleteId(id);
  };

  const cancelDelete = (e) => {
    if (e) e.stopPropagation();
    setConfirmDeleteId(null);
  };

  const confirmDelete = async (e, id) => {
    e.stopPropagation();
    try {
      setActionError("");
      setBusyId(id);
      await deleteConversation?.(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err.message || "Failed to delete conversation.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      <div
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-200 z-40 md:hidden ${
          sidebarOpen ? "opacity-100 visible" : "opacity-0 invisible pointer-events-none"
        }`}
      />

      {/* Responsive Sidebar: slide-over drawer on mobile, collapsible panel on desktop */}
      <aside
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        aria-label="Conversations sidebar"
        className={`fixed inset-y-0 left-0 z-50 w-[280px] shrink-0 transition-all duration-300 ease-out md:static md:z-20 ${
          sidebarOpen
            ? "translate-x-0 shadow-[6px_0_32px_rgba(0,0,0,0.45)] md:w-[272px] md:shadow-none md:border-r md:border-[var(--border-color)]"
            : "-translate-x-full md:translate-x-0 md:w-0 md:overflow-hidden md:border-r-0"
        }`}
        style={{
          background: "var(--bg-sidebar)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
        }}
      >
        <div className="flex flex-col h-full w-[280px] md:w-[272px]">
          {/* Header */}
          <div className="h-14 px-4 border-b border-[var(--border-color)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="relative w-7 h-7 drop-shadow-[0_0_8px_var(--accent-glow)]">
                <Image src="/Rudra logo.png" fill className="object-contain" alt="Rudra" />
              </div>
              <span className="font-semibold text-sm tracking-tight text-[var(--text-primary)] select-none">
                Rudra AI
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center bg-[var(--bg-card)]/70 border border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          {/* New Chat & Search */}
          <div className="p-3.5 space-y-2.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                if (isCreatingChat) return;
                createNewChat();
                closeOnMobile();
              }}
              disabled={isCreatingChat}
              className={`neo-btn w-full min-h-[42px] px-4 py-2 rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2 transition-all duration-200 ${
                isCreatingChat ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
              }`}
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              <span>{isCreatingChat ? "Creating..." : "New chat"}</span>
            </motion.button>

            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                aria-label="Search conversations"
                className="neo-input w-full min-h-[38px] pl-8 pr-8 py-1.5 rounded-xl text-xs bg-[var(--bg-input)] text-[var(--text-primary)] placeholder-[var(--text-muted)]"
              />
              <Search
                className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.75}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>

          {/* Action Error Feedback */}
          <AnimatePresence>
            {actionError && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mx-3.5 mb-2 px-3 py-2 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 text-[11px] flex items-center justify-between gap-2 shrink-0"
              >
                <span className="truncate">{actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError("")}
                  className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Conversation History List */}
          <div className="flex-1 px-3 overflow-y-auto text-xs space-y-1 scrollbar-thin pb-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)] px-2.5 py-1">
              Recent conversations
            </div>

            {conversations.length === 0 && (
              <div className="opacity-60 text-center mt-10 py-4 select-none flex flex-col items-center gap-2 text-[var(--text-muted)]">
                <MessageSquare className="w-5 h-5" strokeWidth={1.75} />
                <span>No conversations yet</span>
              </div>
            )}

            {conversations.length > 0 && filteredConversations.length === 0 && (
              <div className="opacity-60 text-center mt-8 py-4 select-none text-[var(--text-muted)]">
                No matching chats
              </div>
            )}

            {filteredConversations.map((conv) => {
              const isActive = activeConversation === conv.id;
              const isEditing = editingId === conv.id;
              const isConfirmingDelete = confirmDeleteId === conv.id;
              const isBusy = busyId === conv.id;

              return (
                <div
                  key={conv.id}
                  onClick={() => {
                    if (isEditing || isConfirmingDelete || isBusy) return;
                    loadConversation(conv.id);
                    closeOnMobile();
                  }}
                  className={`relative min-h-[40px] px-2.5 py-2 rounded-xl cursor-pointer transition-all duration-150 flex items-center gap-2 group select-none ${
                    isActive
                      ? "bg-gradient-to-r from-[var(--accent-color)]/15 to-transparent border-l-2 border-[var(--accent-color)] text-[var(--text-primary)]"
                      : "hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] border-l-2 border-transparent"
                  }`}
                >
                  <MessageSquare
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? "text-[var(--accent-color)]" : "text-[var(--text-muted)]"
                    }`}
                    strokeWidth={1.75}
                  />

                  {isEditing ? (
                    <div
                      className="flex items-center gap-1 flex-1 min-w-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        value={editingTitle}
                        autoFocus
                        maxLength={100}
                        disabled={isBusy}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            saveRename(e, conv.id);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            cancelRename(e);
                          }
                        }}
                        className="neo-input flex-1 min-w-0 px-2 py-1 rounded-lg text-xs"
                        aria-label="Edit conversation title"
                      />
                      <button
                        type="button"
                        onClick={(e) => saveRename(e, conv.id)}
                        disabled={isBusy}
                        title="Save title"
                        aria-label="Save title"
                        className="p-1.5 rounded-md text-emerald-400 hover:bg-emerald-500/10 cursor-pointer disabled:opacity-40"
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={cancelRename}
                        disabled={isBusy}
                        title="Cancel rename"
                        aria-label="Cancel rename"
                        className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-white/5 cursor-pointer disabled:opacity-40"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  ) : isConfirmingDelete ? (
                    <div
                      className="flex items-center justify-between gap-1.5 flex-1 min-w-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[11px] font-medium text-red-400 truncate">
                        Delete chat?
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => confirmDelete(e, conv.id)}
                          disabled={isBusy}
                          className="px-2 py-1 rounded-md bg-red-500/20 border border-red-500/40 text-red-300 text-[10px] font-semibold hover:bg-red-500/30 cursor-pointer disabled:opacity-40"
                        >
                          {isBusy ? "..." : "Yes"}
                        </button>
                        <button
                          type="button"
                          onClick={cancelDelete}
                          disabled={isBusy}
                          className="px-2 py-1 rounded-md bg-white/5 border border-[var(--border-color)] text-[var(--text-muted)] text-[10px] font-medium hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                        >
                          No
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="truncate font-medium flex-1">
                        {conv.title || "New Chat"}
                      </span>

                      <div className="flex items-center gap-0.5 shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => startRename(e, conv)}
                          title="Rename chat"
                          aria-label={`Rename ${conv.title || "New Chat"}`}
                          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => requestDelete(e, conv.id)}
                          title="Delete chat"
                          aria-label={`Delete ${conv.title || "New Chat"}`}
                          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* User Footer Card */}
          <div className="p-3 border-t border-[var(--border-color)] bg-black/15 shrink-0 space-y-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {user ? (
              <>
                <Link
                  href="/profile"
                  onClick={closeOnMobile}
                  className="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--bg-hover)] hover:border-[var(--accent-color)]/35 border border-[var(--border-color)] transition-all"
                >
                  <UserAvatar user={user} sizeClass="w-9 h-9 text-sm" roundedClass="rounded-full" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {user.username}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {user.email || "Manage profile & memory"}
                    </div>
                  </div>
                </Link>

                <div className="grid grid-cols-3 gap-1.5">
                  <Link
                    href="/profile"
                    onClick={closeOnMobile}
                    className="min-h-[34px] flex items-center justify-center gap-1 rounded-xl border border-[var(--border-color)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <User className="w-3 h-3" strokeWidth={1.75} />
                    <span>Profile</span>
                  </Link>
                  <Link
                    href="/settings"
                    onClick={closeOnMobile}
                    className="min-h-[34px] flex items-center justify-center gap-1 rounded-xl border border-[var(--border-color)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <Settings className="w-3 h-3" strokeWidth={1.75} />
                    <span>Settings</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="min-h-[34px] flex items-center justify-center gap-1 rounded-xl border border-red-500/20 bg-red-500/10 text-[11px] font-medium text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3 h-3" strokeWidth={1.75} />
                    <span>{isLoggingOut ? "..." : "Logout"}</span>
                  </button>
                </div>
              </>
            ) : (
              <Link
                href="/login"
                className="neo-btn w-full min-h-[40px] flex items-center justify-center rounded-xl text-xs font-semibold text-white"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
