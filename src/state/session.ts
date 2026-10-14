import { create } from "zustand";

export type HomeMode = "leaf" | "weed";
export type Pending = null | "waiting" | "ready";
export type IrisOrigin = { x: number; y: number; key: number };

/** In-memory app state that is not saved between launches (parts of `S` in the design). */
type SessionStore = {
  homeMode: HomeMode;
  pending: Pending;
  /** Scan mode chosen when the camera opens (`S.mode`). */
  mode: HomeMode;
  iris: IrisOrigin | null;
  setHomeMode: (m: HomeMode) => void;
  setPending: (p: Pending) => void;
  setMode: (m: HomeMode) => void;
  startIris: (x: number, y: number) => void;
  clearIris: () => void;
};

export const useSession = create<SessionStore>()((set) => ({
  homeMode: "leaf",
  pending: null,
  mode: "leaf",
  iris: null,
  setHomeMode: (homeMode) => set({ homeMode }),
  setPending: (pending) => set({ pending }),
  setMode: (mode) => set({ mode }),
  startIris: (x, y) => set({ iris: { x, y, key: Date.now() } }),
  clearIris: () => set({ iris: null }),
}));
