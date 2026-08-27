"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

export default function ProfilePage() {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const router = useRouter();

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const res = await fetch("/api/auth/me");

                if (res.ok) {
                    const data = await res.json();
                    setUser(data);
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
        };

        fetchProfile();
    }, [router]);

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

    if (loading) {
        return (
            <div className="h-screen w-screen relative flex items-center justify-center futuristic-bg bg-[var(--bg-main)]">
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
            <div className="h-screen w-screen relative flex flex-col items-center justify-center futuristic-bg bg-[var(--bg-main)] text-center p-6">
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
        day: "numeric"
    });

    const initialLetter = user.username.charAt(0).toUpperCase();

    return (
        <div className="h-screen w-screen relative overflow-hidden futuristic-bg bg-[var(--bg-main)] p-6 sm:p-12 flex items-center justify-center">
            
            {/* Shifting radial lighting elements */}
            <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-orange-600/10 rounded-full blur-3xl pointer-events-none"></div>
            <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none"></div>

            <div className="glass-card max-w-3xl w-full rounded-3xl p-6 sm:p-8 z-10 border border-[var(--border-color)] bg-[var(--bg-card)]/50 backdrop-blur-xl transition-all duration-300 shadow-2xl overflow-y-auto max-h-[90vh] scrollbar-thin">
                
                {/* Back to Chat header button */}
                <div className="flex justify-between items-center mb-8">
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
                <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-[var(--border-color)] mb-8 select-none">
                    <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-3xl font-black bg-gradient-to-tr from-[var(--accent-color)] to-orange-400 text-white shadow-xl shadow-[var(--accent-glow)]">
                        {initialLetter}
                    </div>
                    <div className="text-center sm:text-left">
                        <h2 className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-[var(--text-primary)] to-[var(--text-secondary)] bg-clip-text text-transparent">
                            {user.username}
                        </h2>
                        <p className="text-xs sm:text-sm text-[var(--accent-color)] font-semibold mt-1">
                            Rudra AI Premium Member
                        </p>
                    </div>
                </div>

                {/* Profile Grid metrics */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 select-none">
                    {/* User Metadata */}
                    <div className="glass-card p-5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)]/30 space-y-4">
                        <div className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                            Account Information
                        </div>
                        
                        <div className="space-y-3 text-xs sm:text-sm">
                            <div className="flex justify-between">
                                <span className="text-[var(--text-muted)]">Email</span>
                                <span className="font-semibold text-[var(--text-primary)]">{user.email}</span>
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
                                <div className="text-2xl font-black text-green-500">Active</div>
                                <div className="text-[9px] sm:text-[10px] font-bold text-[var(--text-muted)] uppercase mt-1">
                                    Memory Node
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Account Actions */}
                <div className="flex flex-col sm:flex-row gap-4 justify-end border-t border-[var(--border-color)] pt-8">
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
