"use client";

import { useEffect, useSyncExternalStore } from "react";

function subscribe(callback) {
  window.addEventListener("storage", callback);
  window.addEventListener("theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("theme-change", callback);
  };
}

function getSnapshot() {
  if (typeof window === "undefined") return "dark";
  return localStorage.getItem("theme") || "dark";
}

function getServerSnapshot() {
  return "dark";
}

export function setThemePreference(nextTheme) {
  if (typeof window === "undefined") return;
  const resolved = nextTheme === "light" ? "light" : "dark";
  localStorage.setItem("theme", resolved);
  document.documentElement.classList.toggle("light", resolved === "light");
  window.dispatchEvent(new Event("theme-change"));
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
  }, [theme]);

  return {
    theme,
    setTheme: setThemePreference,
    toggleTheme: () => setThemePreference(theme === "dark" ? "light" : "dark"),
  };
}
