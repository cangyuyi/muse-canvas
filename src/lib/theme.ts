"use client";

import { create } from "zustand";

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

type ThemeState = {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  init: () => void;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
};

const KEY = "muse-theme";

function media() {
  return window.matchMedia("(prefers-color-scheme: dark)");
}

function resolve(mode: ThemeMode): ResolvedTheme {
  if (mode === "system") return media().matches ? "dark" : "light";
  return mode;
}

function apply(theme: ResolvedTheme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

const bootTheme: ResolvedTheme =
  typeof document !== "undefined" &&
  document.documentElement.dataset.theme === "light"
    ? "light"
    : "dark";

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: "system",
  resolved: bootTheme,

  init: () => {
    let mode: ThemeMode = "system";
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "light" || saved === "dark" || saved === "system") mode = saved;
    } catch {
      /* ignore */
    }
    const resolved = resolve(mode);
    apply(resolved);
    set({ mode, resolved });

    const onChange = () => {
      if (get().mode !== "system") return;
      const next = resolve("system");
      apply(next);
      set({ resolved: next });
    };
    try {
      media().addEventListener("change", onChange);
    } catch {
      /* older safari */
    }
  },

  setMode: (mode) => {
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* ignore */
    }
    const resolved = resolve(mode);
    apply(resolved);
    set({ mode, resolved });
  },

  toggle: () => {
    get().setMode(get().resolved === "dark" ? "light" : "dark");
  },
}));