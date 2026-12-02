import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "../lib/motion";
import { readStoredPreference, systemTheme, THEME_STORAGE_KEY, ThemeContext, type ResolvedTheme, type ThemePreference } from "./theme-context";

const SWITCH_MS = 450;

/**
 * Owns data-theme on <html> after first paint (the inline script in index.html sets it before
 * paint, so there is no flash). "system" follows the OS setting live.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(readStoredPreference);
  const [system, setSystem] = useState<ResolvedTheme>(systemTheme);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystem(mq.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolved: ResolvedTheme = preference === "system" ? system : preference;

  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("data-theme") === resolved) return;
    let timer: number | undefined;
    if (!prefersReducedMotion()) {
      root.classList.add("theme-switching");
      timer = window.setTimeout(() => root.classList.remove("theme-switching"), SWITCH_MS);
    }
    root.setAttribute("data-theme", resolved);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      root.classList.remove("theme-switching");
    };
  }, [resolved]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage can be blocked; the choice still applies for this session.
    }
  }, []);

  const value = useMemo(() => ({ preference, resolved, setPreference }), [preference, resolved, setPreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
