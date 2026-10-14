import { create } from "zustand";

import { useProfile, type Crop, type FarmType, type Focus } from "./profile";

export type ObCrop = Crop | "other";
export type ObFarm = FarmType | "other";

/** The first-time tutorial's answers while it runs (`S.ob` in the design). Saved to the profile at the end. */
export type Ob = {
  step: number;
  dir: "fwd" | "bwd";
  prevPct: number;
  name: string;
  crops: ObCrop[];
  custom: string[];
  farms: ObFarm[];
  farmOther: string;
  foci: Focus[];
  demo: boolean;
  demoRunning: boolean;
  met: number[];
  sel: number;
  allSaid: boolean;
  lastCrop: ObCrop | null;
};

type Store = { ob: Ob; patch: (p: Partial<Ob> | ((o: Ob) => Partial<Ob>)) => void; start: () => void };

const blank = (): Ob => ({
  step: 0,
  dir: "fwd",
  prevPct: 0,
  name: "",
  crops: [],
  custom: [],
  farms: [],
  farmOther: "",
  foci: [],
  demo: false,
  demoRunning: false,
  met: [],
  sel: 0,
  allSaid: false,
  lastCrop: null,
});

export const useOb = create<Store>()((set) => ({
  ob: blank(),
  patch: (p) => set((s) => ({ ob: { ...s.ob, ...(typeof p === "function" ? p(s.ob) : p) } })),
  // getStarted: pre-fill from whatever the profile already has
  start: () => {
    const p = useProfile.getState();
    set({
      ob: {
        ...blank(),
        name: p.name || "",
        crops: p.crops.slice(),
        custom: p.customCrops.slice(),
        farms: [...p.farmTypes, ...(p.farmOther ? (["other"] as const) : [])],
        farmOther: p.farmOther || "",
        foci: p.focus.slice(),
      },
    });
  },
}));

export const OB_STEPS = 6;
export const obPct = (st: number) => Math.min(100, ((st + 1) / OB_STEPS) * 100);

/** `obValid()`: whether Continue is enabled on this step. */
export function obValid(o: Ob) {
  const cropsOk = o.crops.some((c) => c !== "other") || o.custom.length > 0;
  const farmOk = o.farms.length > 0 && (!o.farms.includes("other") || o.farmOther.trim().length > 0);
  return [true, cropsOk, farmOk, o.foci.length > 0, o.demo, true][o.step] ?? true;
}
