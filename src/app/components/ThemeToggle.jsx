"use client";

import React, { useState, useEffect } from 'react'

const ThemeToggle = () => {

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
            className="px-4 py-2 rounded-lg border text-sm font-medium transition"
            style={{
                background: "var(--bg-card)",
                borderColor: "var(--border-color)",
            }}
        >
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
        </button>
    )
}

export default ThemeToggle