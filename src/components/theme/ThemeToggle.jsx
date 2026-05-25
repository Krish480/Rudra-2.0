"use client";

import React, { useState, useEffect } from "react";

export default function ThemeToggle() {
    const [theme, setTheme] = useState("dark");

    useEffect(() => {
        const savedTheme = localStorage.getItem("theme");
        if (savedTheme) {
            document.documentElement.classList.toggle("light", savedTheme === "light");
            setTheme(savedTheme);
        }
    }, []);

    const toggleTheme = () => {
        const newTheme = theme === "dark" ? "light" : "dark";
        document.documentElement.classList.toggle("light", newTheme === "light");
        localStorage.setItem("theme", newTheme);
        setTheme(newTheme);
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
