import { create } from "zustand";
import { persist } from "zustand/middleware";

import { jsonStorage } from "./storage";

/** "cropsage-onboarded-v1": whether the first-time tutorial has been finished or skipped. */
export const useOnboarded = create<{ onboarded: boolean; setOnboarded: (v: boolean) => void }>()(
  persist(
    (set) => ({
      onboarded: false,
      setOnboarded: (onboarded) => set({ onboarded }),
    }),
    { name: "cropsage-onboarded-v1", storage: jsonStorage, partialize: ({ onboarded }) => ({ onboarded }) },
  ),
);
