import { create } from "zustand";
import { persist } from "zustand/middleware";

import { jsonStorage } from "./storage";

export type CheckKind = "leaf" | "field";

/** A saved check. `t` is the text key of its title, like the design. */
export type Check = {
  t: "rEarly" | "rWeeds";
  kind: CheckKind;
  ts: number;
};

type ChecksStore = {
  checks: Check[];
  /** Newest first, like `S.checks.unshift` in the design. */
  add: (check: Omit<Check, "ts">) => void;
  clear: () => void;
};

export const useChecks = create<ChecksStore>()(
  persist(
    (set) => ({
      checks: [],
      add: (check) => set((s) => ({ checks: [{ ...check, ts: Date.now() }, ...s.checks] })),
      clear: () => set({ checks: [] }),
    }),
    {
      name: "cropsage-checks",
      storage: jsonStorage,
      partialize: ({ checks }) => ({ checks }),
    },
  ),
);
