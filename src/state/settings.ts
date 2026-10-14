import { AccessibilityInfo } from "react-native";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Lang } from "@/i18n";
import { jsonStorage } from "./storage";

export type ThemeSetting = "system" | "light" | "dark";
export type TextSize = 1 | 2 | 3;

export type Settings = {
  lang: Lang;
  theme: ThemeSetting;
  notify: boolean;
  haptics: boolean;
  text: TextSize;
  motion: boolean; // reduce motion
  contrast: boolean; // high contrast
  speak: boolean;
};

type SettingsStore = Settings & {
  /** Whether `motion` has been seeded from the phone's reduce-motion setting yet. */
  motionSeeded: boolean;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  toggle: (key: "notify" | "haptics" | "motion" | "contrast" | "speak") => void;
};

// Defaults from `SET` in the design. `motion` starts from the system setting (sysReduce).
export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      lang: "en",
      theme: "system",
      notify: true,
      haptics: true,
      text: 1,
      motion: false,
      contrast: false,
      speak: false,
      motionSeeded: false,
      set: (key, value) => set({ [key]: value } as Partial<SettingsStore>),
      toggle: (key) => set((s) => ({ [key]: !s[key] }) as Partial<SettingsStore>),
    }),
    {
      name: "cropsage-settings",
      storage: jsonStorage,
      partialize: ({ set: _set, toggle: _toggle, ...rest }) => rest,
      onRehydrateStorage: () => (state) => {
        if (!state || state.motionSeeded) return;
        AccessibilityInfo.isReduceMotionEnabled()
          .catch(() => false)
          .then((reduce) => useSettings.setState({ motion: reduce, motionSeeded: true }));
      },
    },
  ),
);
