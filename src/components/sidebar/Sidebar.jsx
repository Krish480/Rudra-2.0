"use client";

import { useState, useEffect } from "react";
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
    isCreatingChat
}) {
    const [user, setUser] = useState(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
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
                        >
                            ✕
                        </button>
                    </div>

                    {/* New Chat Button */}
                    <div className="p-6 shrink-0">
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
                    </div>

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

                        {conversations.map((conv) => {
                            const isActive = activeConversation === conv.id;
                            return (
                                <div
                                    key={conv.id}
                                    onClick={() => {
                                        loadConversation(conv.id);
                                        setSidebarOpen(false);
                                    }}
                                    className={`relative p-3 rounded-xl cursor-pointer transition-all duration-300 flex items-center gap-2 group select-none hover:translate-x-1.5 ${
                                        isActive
                                            ? "bg-gradient-to-r from-[var(--accent-color)]/10 to-[var(--accent-color)]/0 border-l-2 border-[var(--accent-color)] text-[var(--text-primary)] pl-4 shadow-sm"
                                            : "hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] border-l-2 border-transparent pl-3"
                                    }`}
                                >
                                    <span className={`text-xs transition-colors duration-300 ${isActive ? "text-[var(--accent-color)]" : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]"}`}>
                                        💬
                                    </span>
                                    <span className="truncate font-medium flex-1">
                                        {conv.title || "New Chat"}
                                    </span>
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
