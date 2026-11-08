import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { CheckResult } from "@/lib/types";
import { jsonStorage } from "./storage";

export type CheckKind = "leaf" | "field";

/** A saved check. */
export type Check = {
  id: string;
  kind: CheckKind;
  ts: number;
  /** The AI answer to show again. Null only for checks saved before the backend existed. */
  result: CheckResult | null;
  /** Text key of the title for those older checks ("rEarly" / "rWeeds"). */
  t?: "rEarly" | "rWeeds";
  /** The photo kept on this phone, and the server's short-lived link to it. */
  photoUri: string | null;
  photoUrl: string | null;
  /** Weed checks: the id of the overlay the server keeps until this check is uploaded, then the server's link to it. */
  overlayId?: string | null;
  overlayUrl?: string | null;
  /** True once the server has it. */
  synced: boolean;
};

type ChecksStore = {
  checks: Check[];
  /** Newest first, like `S.checks.unshift` in the design. */
  add: (check: Check) => void;
  markSynced: (id: string) => void;
  /** Merge the server's checks in (by id); local unsynced checks are kept. */
  merge: (remote: Check[]) => void;
  replaceAll: (checks: Check[]) => void;
  clear: () => void;
};

const byNewest = (a: Check, b: Check) => b.ts - a.ts;

export const useChecks = create<ChecksStore>()(
  persist(
    (set) => ({
      checks: [],
      add: (check) => set((s) => ({ checks: [check, ...s.checks.filter((c) => c.id !== check.id)] })),
      markSynced: (id) => set((s) => ({ checks: s.checks.map((c) => (c.id === id ? { ...c, synced: true } : c)) })),
      merge: (remote) =>
        set((s) => {
          const local = new Map(s.checks.map((c) => [c.id, c]));
          for (const r of remote) {
            const mine = local.get(r.id);
            local.set(r.id, mine ? { ...mine, photoUrl: r.photoUrl, overlayUrl: r.overlayUrl, synced: true } : r);
          }
          return { checks: [...local.values()].sort(byNewest) };
        }),
      replaceAll: (checks) => set({ checks: [...checks].sort(byNewest) }),
      clear: () => set({ checks: [] }),
    }),
    {
      name: "cropsage-checks",
      storage: jsonStorage,
      version: 1,
      partialize: ({ checks }) => ({ checks }),
      // v0 checks were { t, kind, ts } with no id or AI result. Keep them, marked as already synced
      // (there is nothing to upload for them).
      migrate: (persisted, version) => {
        const state = persisted as { checks?: Partial<Check>[] };
        if (version < 1) {
          state.checks = (state.checks ?? []).map((c) => ({
            id: randomUUID(),
            kind: c.kind ?? "leaf",
            ts: c.ts ?? Date.now(),
            result: null,
            t: c.t,
            photoUri: null,
            photoUrl: null,
            synced: true,
          }));
        }
        return state as { checks: Check[] };
      },
    },
  ),
);
