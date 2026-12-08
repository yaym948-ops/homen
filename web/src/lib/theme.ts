import { useSyncExternalStore } from "react";

/**
 * Site colour theme. The first visit follows the device; once the user presses the toggle the
 * choice is kept in this browser. One shared store, so every toggle on the page stays in step.
 */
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

const media = typeof window !== "undefined" ? window.matchMedia?.("(prefers-color-scheme: dark)") : undefined;
let current: Theme = saved() ?? (media?.matches ? "dark" : "light");
const listeners = new Set<() => void>();

function apply() {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", current === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", current === "dark" ? "#081414" : "#0A1F1F");
}
function set(t: Theme) {
  current = t;
  apply();
  listeners.forEach((l) => l());
}

apply();
media?.addEventListener?.("change", (e) => { if (!saved()) set(e.matches ? "dark" : "light"); });

export function toggleTheme() {
  const next: Theme = current === "dark" ? "light" : "dark";
  try { localStorage.setItem(KEY, next); } catch { /* private mode: still switches for this visit */ }
  set(next);
}

export function useTheme() {
  const theme = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current, () => current);
  return { theme, toggle: toggleTheme };
}
