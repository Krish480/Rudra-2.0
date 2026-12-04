"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ThemeToggle from "../theme/ThemeToggle";

export default function Sidebar({
    sidebarOpen,
    setSidebarOpen,
    conversations = [],
    activeConversation,
    createNewChat,
    loadConversation,
    renameConversation,
    deleteConversation,
    isCreatingChat
}) {
    const [user, setUser] = useState(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    // Search, rename & delete states
    const [searchQuery, setSearchQuery] = useState("");
    const [editingId, setEditingId] = useState(null);
    const [editingTitle, setEditingTitle] = useState("");
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const [actionError, setActionError] = useState("");

    const router = useRouter();

    // Authenticate and fetch user profile dynamically
    useEffect(() => {
        const checkAuth = async () => {
            try {
                const res = await fetch("/api/auth/me");
                if (res.ok) {
                    const data = await res.json();
                    setUser(data);
                } else {
                    setUser(null);
                }
            } catch (err) {
                console.error("Sidebar Auth Check Failure:", err);
                setUser(null);
            }
        };

        checkAuth();
        window.addEventListener("auth-change", checkAuth);
        return () => window.removeEventListener("auth-change", checkAuth);
    }, []);

    const filteredConversations = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return conversations;
        return conversations.filter((conv) =>
            (conv.title || "New Chat").toLowerCase().includes(q)
        );
    }, [conversations, searchQuery]);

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
        setUser(null);
        setMenuOpen(false);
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
            {/* Backdrop Overlay with dynamic blurs */}
            <div
                onClick={() => {
                    setSidebarOpen(false);
                    setMenuOpen(false);
                }}
                className={`fixed inset-0 bg-black/65 backdrop-blur-md transition-all duration-300 z-40
        ${sidebarOpen ? "opacity-100 visible" : "opacity-0 invisible"}`}
            />

            {/* Sidebar main body */}
            <div
                className={`fixed top-0 left-0 h-full w-72 z-50 transform transition-all duration-300 cubic-bezier(0.16, 1, 0.3, 1)
        ${sidebarOpen ? "translate-x-0 shadow-[5px_0_30px_rgba(0,0,0,0.5)]" : "-translate-x-full"}`}
                style={{
                    background: "var(--bg-sidebar)",
                    backdropFilter: "blur(20px)",
                    WebkitBackdropFilter: "blur(20px)",
                    borderRight: "1px solid var(--border-color)"
                }}
            >
                <div className="flex flex-col h-full relative">

                    {/* Header */}
                    <div className="p-6 border-b border-[var(--border-color)] flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="relative w-8 h-8 drop-shadow-[0_0_8px_var(--accent-glow)]">
                                <Image
                                    src="/Rudra logo.png"
                                    fill
                                    className="object-contain"
                                    alt="Rudra"
                                />
                            </div>
                            <h2 className="font-bold text-lg bg-gradient-to-r from-[var(--text-primary)] via-[var(--text-secondary)] to-[var(--text-primary)] bg-clip-text text-transparent tracking-wide select-none">
                                Rudra AI
                            </h2>
                        </div>

                        <button
                            onClick={() => {
                                setSidebarOpen(false);
                                setMenuOpen(false);
                            }}
                            className="w-7 h-7 rounded-full flex items-center justify-center bg-black/20 border border-[var(--border-color)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
                            aria-label="Close Sidebar"
                        >
                            ✕
                        </button>
                    </div>

                    {/* New Chat & Search */}
                    <div className="p-4 space-y-3 shrink-0">
                        <button
                            onClick={() => {
                                if (isCreatingChat) return;
                                createNewChat();
                                setSidebarOpen(false);
                            }}
                            disabled={isCreatingChat}
                            className={`neo-btn w-full px-4 py-3 rounded-xl font-semibold text-sm transition-all duration-300 ${isCreatingChat ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                        >
                            {isCreatingChat ? "Creating..." : "+ New Chat"}
                        </button>

                        {/* Search Filter Input */}
                        <div className="relative">
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search conversations..."
                                aria-label="Search conversations"
                                className="neo-input w-full pl-8 pr-7 py-2 rounded-xl text-xs bg-[var(--bg-input)] text-[var(--text-primary)] placeholder-[var(--text-muted)]"
                            />
                            <svg
                                className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                            </svg>
                            {searchQuery && (
                                <button
                                    onClick={() => setSearchQuery("")}
                                    aria-label="Clear search"
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs cursor-pointer"
                                >
                                    ✕
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Action Error Feedback */}
                    {actionError && (
                        <div className="mx-4 mb-2 px-3 py-2 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 text-[11px] flex items-center justify-between gap-2">
                            <span className="truncate">{actionError}</span>
                            <button
                                onClick={() => setActionError("")}
                                className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                                aria-label="Dismiss error"
                            >
                                ✕
                            </button>
                        </div>
                    )}

                    {/* Conversation History List (Scrollable Area) */}
                    <div className="flex-1 px-4 overflow-y-auto text-xs space-y-1.5 scrollbar-thin pb-24">
                        <div className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest px-3 mb-2">
                            Recent Chats
                        </div>

                        {conversations.length === 0 && (
                            <div className="opacity-45 text-center mt-12 py-4 select-none">
                                <div className="text-xl mb-1">💬</div>
                                No conversations yet
                            </div>
                        )}

                        {conversations.length > 0 && filteredConversations.length === 0 && (
                            <div className="opacity-55 text-center mt-8 py-4 select-none text-[var(--text-muted)]">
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
                                        setSidebarOpen(false);
                                    }}
                                    className={`relative p-2.5 rounded-xl cursor-pointer transition-all duration-300 flex items-center gap-2 group select-none ${
                                        isActive
                                            ? "bg-gradient-to-r from-[var(--accent-color)]/10 to-[var(--accent-color)]/0 border-l-2 border-[var(--accent-color)] text-[var(--text-primary)] pl-3 shadow-sm"
                                            : "hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] border-l-2 border-transparent pl-2.5"
                                    }`}
                                >
                                    <span className={`text-xs shrink-0 transition-colors duration-300 ${isActive ? "text-[var(--accent-color)]" : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]"}`}>
                                        💬
                                    </span>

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
                                                onClick={(e) => saveRename(e, conv.id)}
                                                disabled={isBusy}
                                                title="Save title"
                                                aria-label="Save title"
                                                className="px-1.5 py-1 rounded-md text-green-400 hover:bg-green-500/10 cursor-pointer disabled:opacity-40"
                                            >
                                                ✓
                                            </button>
                                            <button
                                                onClick={cancelRename}
                                                disabled={isBusy}
                                                title="Cancel rename"
                                                aria-label="Cancel rename"
                                                className="px-1.5 py-1 rounded-md text-[var(--text-muted)] hover:bg-white/5 cursor-pointer disabled:opacity-40"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ) : isConfirmingDelete ? (
                                        <div
                                            className="flex items-center justify-between gap-1.5 flex-1 min-w-0"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <span className="text-[11px] font-semibold text-red-400 truncate">
                                                Delete chat?
                                            </span>
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    onClick={(e) => confirmDelete(e, conv.id)}
                                                    disabled={isBusy}
                                                    className="px-2 py-0.5 rounded-md bg-red-500/20 border border-red-500/40 text-red-300 text-[10px] font-bold hover:bg-red-500/30 cursor-pointer disabled:opacity-40"
                                                >
                                                    {isBusy ? "..." : "Yes"}
                                                </button>
                                                <button
                                                    onClick={cancelDelete}
                                                    disabled={isBusy}
                                                    className="px-2 py-0.5 rounded-md bg-white/5 border border-[var(--border-color)] text-[var(--text-muted)] text-[10px] font-semibold hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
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

                                            <div className="flex items-center gap-0.5 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                                                <button
                                                    onClick={(e) => startRename(e, conv)}
                                                    title="Rename chat"
                                                    aria-label={`Rename ${conv.title || "New Chat"}`}
                                                    className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 cursor-pointer"
                                                >
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 112.828 2.828L11.828 15.828a2 2 0 01-1.414.586H7v-3a2 2 0 01.586-1.414z" />
                                                    </svg>
                                                </button>
                                                <button
                                                    onClick={(e) => requestDelete(e, conv.id)}
                                                    title="Delete chat"
                                                    aria-label={`Delete ${conv.title || "New Chat"}`}
                                                    className="p-1 rounded-md text-[var(--text-muted)] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                                                >
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3M4 7h16" />
                                                    </svg>
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* User Popup Dropdown Menu (Floats above footer) */}
                    {menuOpen && (
                        <div className="absolute bottom-20 left-4 right-4 bg-[var(--bg-card)]/95 backdrop-blur-xl border border-[var(--border-color)] rounded-2xl p-2.5 shadow-2xl z-[60] flex flex-col gap-1 select-none animate-fade-in">
                            {user ? (
                                <>
                                    <div className="px-3 py-2 border-b border-[var(--border-color)] mb-1">
                                        <div className="text-[9px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Logged In As</div>
                                        <div className="text-xs font-bold text-[var(--text-primary)] truncate mt-0.5">{user.username}</div>
                                    </div>
                                    <Link
                                        href="/profile"
                                        onClick={() => {
                                            setMenuOpen(false);
                                            setSidebarOpen(false);
                                        }}
                                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                                    >
                                        👤 View Profile
                                    </Link>
                                    <button
                                        onClick={handleLogout}
                                        disabled={isLoggingOut}
                                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 transition-all text-left w-full border-none outline-none bg-transparent ${isLoggingOut ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                                    >
                                        🚪 {isLoggingOut ? "Signing Out..." : "Sign Out"}
                                    </button>
                                </>
                            ) : (
                                <>
                                    <Link
                                        href="/login"
                                        onClick={() => {
                                            setMenuOpen(false);
                                            setSidebarOpen(false);
                                        }}
                                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                                    >
                                        🔑 Sign In
                                    </Link>
                                    <Link
                                        href="/register"
                                        onClick={() => {
                                            setMenuOpen(false);
                                            setSidebarOpen(false);
                                        }}
                                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                                    >
                                        📝 Create Account
                                    </Link>
                                </>
                            )}
                        </div>
                    )}

                    {/* Sticky Footer (Profile + Theme Toggle) */}
                    <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-[var(--border-color)] bg-black/10 relative flex flex-col gap-3 shrink-0">
                        <div className="flex items-center justify-between gap-2.5">
                            {/* Profile Trigger Button */}
                            <button
                                onClick={() => setMenuOpen(!menuOpen)}
                                className="flex-1 flex items-center gap-3 p-2 rounded-xl bg-[var(--bg-hover)] hover:bg-[var(--bg-hover)]/80 border border-[var(--border-color)] hover:border-[var(--accent-color)]/30 hover:shadow-[0_0_15px_var(--accent-glow)] transition-all duration-300 cursor-pointer text-left select-none outline-none overflow-hidden max-w-[170px]"
                            >
                                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-sm font-bold text-white bg-gradient-to-tr from-[var(--accent-color)] to-orange-400 shadow-md">
                                    {user ? user.username.charAt(0).toUpperCase() : "?"}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                                        {user ? user.username : "Guest User"}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${user ? "bg-green-500 animate-pulse" : "bg-gray-500"}`}></span>
                                        <span className="text-[9px] font-bold text-[var(--text-muted)] uppercase tracking-wider">
                                            {user ? "Online" : "Offline"}
                                        </span>
                                    </div>
                                </div>
                            </button>

                            {/* Theme Toggle Button */}
                            <div className="shrink-0">
                                <ThemeToggle />
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </>
    );
}
