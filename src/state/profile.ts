import { create } from "zustand";
import { persist } from "zustand/middleware";

import { jsonStorage } from "./storage";

export const CROPS = ["tomato", "cucumber", "pepper", "palm", "wheat", "lettuce"] as const;
export type Crop = (typeof CROPS)[number];
export type FarmType = "greenhouse" | "field" | "garden";
export type Focus = "leaves" | "weeds";

export type Profile = {
  name: string;
  farm: string;
  crops: Crop[];
  customCrops: string[];
  farmTypes: FarmType[];
  farmOther: string;
  focus: Focus[];
};

type ProfileStore = Profile & {
  update: (patch: Partial<Profile>) => void;
  toggleCrop: (crop: Crop) => void;
  toggleFarmType: (farm: FarmType) => void;
};

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

// Defaults from `PROF` in the design.
export const useProfile = create<ProfileStore>()(
  persist(
    (set) => ({
      name: "",
      farm: "",
      crops: [],
      customCrops: [],
      farmTypes: [],
      farmOther: "",
      focus: [],
      update: (patch) => set(patch),
      toggleCrop: (crop) => set((s) => ({ crops: toggle(s.crops, crop) })),
      toggleFarmType: (farm) => set((s) => ({ farmTypes: toggle(s.farmTypes, farm) })),
    }),
    {
      name: "cropsage-profile",
      storage: jsonStorage,
      partialize: ({ update: _u, toggleCrop: _c, toggleFarmType: _f, ...rest }) => rest,
    },
  ),
);

/** First word of the saved name, as the design uses in greetings. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
