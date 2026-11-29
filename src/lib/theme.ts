import { getSettings, setSettings } from "./platform";
import { useEffect, useState, useCallback } from "react";
import type { ThemeMode } from "../types";

function applyTheme(mode: ThemeMode) {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
}

export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>("system");

  useEffect(() => {
    let mounted = true;
    getSettings().then((s) => {
      if (!mounted) return;
      setMode(s.theme);
    }).catch(console.error);
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    applyTheme(mode);
    if (mode !== "system") return;
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme(mode);
    preference.addEventListener("change", onChange);
    return () => preference.removeEventListener("change", onChange);
  }, [mode]);

  const change = useCallback(async (next: ThemeMode) => {
    setMode(next);
    applyTheme(next);
    await setSettings({ theme: next });
  }, []);

  const cycle = useCallback(() => {
    const order: ThemeMode[] = ["light", "dark", "system"];
    const i = order.indexOf(mode);
    change(order[(i + 1) % order.length]);
  }, [mode, change]);

  return { mode, setMode: change, cycle };
}
