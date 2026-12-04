"use client";

import React, { useEffect, useSyncExternalStore } from "react";

function subscribe(callback) {
    window.addEventListener("storage", callback);
    window.addEventListener("theme-change", callback);
    return () => {
        window.removeEventListener("storage", callback);
        window.removeEventListener("theme-change", callback);
    };
}

function getSnapshot() {
    return localStorage.getItem("theme") || "dark";
}

function getServerSnapshot() {
    return "dark";
}

export default function ThemeToggle() {
    const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

    useEffect(() => {
        document.documentElement.classList.toggle("light", theme === "light");
    }, [theme]);

    const toggleTheme = () => {
        const newTheme = theme === "dark" ? "light" : "dark";
        localStorage.setItem("theme", newTheme);
        window.dispatchEvent(new Event("theme-change"));
    };

    return (
        <button
            onClick={toggleTheme}
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[var(--accent-color)] text-sm transition-all duration-300 hover:scale-105 active:scale-95 shadow-sm cursor-pointer select-none"
            title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
            {theme === "dark" ? "☀️" : "🌙"}
        </button>
    );
}
