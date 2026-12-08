import { useEffect, useState } from "react";

/** Dashboard colour theme: follows the device unless the user picked one (kept in this browser). */
export type Theme = "light" | "dark";
const KEY = "homen-theme";

function saved(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

const systemDark = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;

/** Applies the theme to <html> while the dashboard is mounted; public pages stay light. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => saved() ?? (systemDark() ? "dark" : "light"));
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#081414" : "#0A1F1F");
    return () => root.classList.remove("dark");
  }, [theme]);
  useEffect(() => {
    if (saved()) return;
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const on = (e: MediaQueryListEvent) => setTheme(e.matches ? "dark" : "light");
    mq?.addEventListener("change", on);
    return () => mq?.removeEventListener("change", on);
  }, []);
  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    try { localStorage.setItem(KEY, next); } catch { /* private mode: still switches for this visit */ }
    setTheme(next);
  }
  return { theme, toggle };
}
