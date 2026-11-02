"use client";

import { create } from "zustand";
import { api } from "./api";
import type { Settings } from "./types";

type SettingsState = {
  data: Settings | null;
  loading: boolean;
  load: () => Promise<void>;
  save: (patch: Record<string, unknown>) => Promise<Settings>;
};

export const useSettingsStore = create<SettingsState>((set) => ({
  data: null,
  loading: false,
  load: async () => {
    set({ loading: true });
    try {
      const data = await api.settings();
      set({ data, loading: false });
    } catch {
      set({ loading: false });
    }
  },
  save: async (patch) => {
    const data = await api.saveSettings(patch);
    set({ data });
    return data;
  },
}));