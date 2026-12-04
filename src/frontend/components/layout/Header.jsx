"use client";

import Image from "next/image";
import ThemeToggle from "../theme/ThemeToggle";
import AiVoiceSettings from "../settings/AiVoiceSettings";

export default function Header({ setSidebarOpen }) {
    return (
        <header
            className="fixed top-0 left-0 right-0 flex items-center justify-between px-6 border-b border-[var(--border-color)] backdrop-blur-md bg-[var(--bg-header)] z-30 select-none transition-all duration-300"
            style={{ height: "var(--header-height)" }}
        >
            <div className="flex items-center gap-4">
                <button
                    onClick={() => setSidebarOpen(true)}
                    className="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[var(--accent-color)] text-lg hover:text-[var(--accent-color)] hover:scale-105 active:scale-95 transition-all duration-300 shadow-md cursor-pointer"
                    title="Open Sidebar"
                >
                    ☰
                </button>

                <div className="flex items-center gap-3">
                    <div className="relative w-8 h-8 drop-shadow-[0_0_8px_var(--accent-glow)] transition-transform duration-300 hover:scale-110">
                        <Image
                            src="/Rudra logo.png"
                            fill
                            className="object-contain"
                            alt="Rudra"
                            priority
                        />
                    </div>
                    <h1 className="font-extrabold text-sm sm:text-base tracking-wider bg-gradient-to-r from-[var(--text-primary)] via-[var(--text-secondary)] to-[var(--text-primary)] bg-clip-text text-transparent uppercase">
                        Rudra 2.0
                    </h1>
                </div>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-2.5">
                <AiVoiceSettings variant="popover" />
                <ThemeToggle />
            </div>
        </header>
    );
}
