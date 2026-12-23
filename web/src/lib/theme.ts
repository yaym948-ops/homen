import { useSyncExternalStore } from "react";

/**
 * Site colour theme. Dark is the default (the identity is Rock Black with gold); once the user presses
 * the toggle the choice is kept in this browser. One shared store, so every toggle on the page stays in step.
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

let current: Theme = saved() ?? "dark";
const listeners = new Set<() => void>();

function apply() {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", current === "dark");
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", current === "dark" ? "#0B0D0C" : "#F4ECE1"));
}
function set(t: Theme) {
  current = t;
  apply();
  listeners.forEach((l) => l());
}

apply();

export function toggleTheme() {
  const next: Theme = current === "dark" ? "light" : "dark";
  try { localStorage.setItem(KEY, next); } catch { /* private mode: still switches for this visit */ }
  set(next);
}

export function useTheme() {
  const theme = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current, () => current);
  return { theme, toggle: toggleTheme };
}
