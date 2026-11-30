"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_KEY = "meditrack-theme";

// The <html> "dark" class is the single source of truth (set before paint in app/layout.tsx).
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  // With no saved choice, follow the device setting when it changes.
  const followSystem = () => {
    try {
      if (!localStorage.getItem(THEME_KEY)) document.documentElement.classList.toggle("dark", media.matches);
    } catch { /* storage unavailable */ }
  };
  media.addEventListener("change", followSystem);
  return () => { observer.disconnect(); media.removeEventListener("change", followSystem); };
}
const isDark = () => document.documentElement.classList.contains("dark");
const serverIsDark = () => false;

export function ThemeToggle({ className = "" }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, serverIsDark);

  function toggle() {
    const next = !dark;
    try { localStorage.setItem(THEME_KEY, next ? "dark" : "light"); } catch { /* storage unavailable */ }
    document.documentElement.classList.toggle("dark", next);
  }

  return (
    <button type="button" data-theme-native onClick={toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white ${className}`}>
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
