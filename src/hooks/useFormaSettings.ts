import { useCallback, useEffect, useState } from "react";
import type { AppSettings, ThemeMode, ToolId } from "../types/forma";

const SETTINGS_KEY = "forma.settings.v1";
const RECENT_KEY = "forma.recentTools.v1";

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return JSON.parse(raw) as AppSettings;
  } catch {
    // ignore storage errors
  }
  return { theme: "system", defaultOutputDir: null, defaultQuality: 90 };
}

function loadRecentTools(): ToolId[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (raw) return JSON.parse(raw) as ToolId[];
  } catch {
    // ignore storage errors
  }
  return [];
}

export function useFormaSettings() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [recentTools, setRecentTools] = useState<ToolId[]>(loadRecentTools);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
    const root = document.documentElement;
    const apply = () => {
      const dark =
        settings.theme === "dark" ||
        (settings.theme === "system" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      root.classList.toggle("dark", dark);
    };
    apply();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings]);

  const recordRecent = useCallback((toolId: ToolId) => {
    setRecentTools((prev) => {
      const next = [toolId, ...prev.filter((t) => t !== toolId)].slice(0, 4);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const cycleTheme = useCallback(() => {
    const order: ThemeMode[] = ["system", "light", "dark"];
    setSettings((s) => ({
      ...s,
      theme: order[(order.indexOf(s.theme) + 1) % order.length],
    }));
  }, []);

  return {
    settings,
    setSettings,
    recentTools,
    recordRecent,
    cycleTheme,
  };
}

