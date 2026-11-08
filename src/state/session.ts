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
  /** The photo the farmer took (`S.photo`); null means the sample stand-in. */
  photo: string | null;
  /** The same photo shrunk and re-encoded as base64 JPEG, ready to send (sample photo included). */
  photoB64: string | null;
  /** The id of the weed overlay the server keeps for the current field photo, stored with the check on Save. */
  overlayId: string | null;
  /** The base model's first answer for the current photo. */
  first: import("@/lib/types").FirstAnswer | null;
  iris: IrisOrigin | null;
  toast: { msg: string; key: number } | null;
  /** The splash plays once per app launch. */
  splashShown: boolean;
  /** My checks filter (`S.hFilter`). */
  hFilter: "all" | "leaf" | "field";
  /** What the server says is mocked ("ai,storage"…), for the development MOCK badge; null when nothing is. */
  mock: string | null;
  setHomeMode: (m: HomeMode) => void;
  setPending: (p: Pending) => void;
  setMode: (m: HomeMode) => void;
  setPhoto: (p: string | null) => void;
  startIris: (x: number, y: number) => void;
  clearIris: () => void;
  setSplashShown: () => void;
};

export const useSession = create<SessionStore>()((set) => ({
  homeMode: "leaf",
  pending: null,
  mode: "leaf",
  photo: null,
  photoB64: null,
  overlayId: null,
  first: null,
  iris: null,
  toast: null,
  splashShown: false,
  hFilter: "all",
  mock: null,
  setHomeMode: (homeMode) => set({ homeMode }),
  setPending: (pending) => set({ pending }),
  setMode: (mode) => set({ mode }),
  setPhoto: (photo) => set({ photo, photoB64: null, overlayId: null, first: null }),
  startIris: (x, y) => set({ iris: { x, y, key: Date.now() } }),
  clearIris: () => set({ iris: null }),
  setSplashShown: () => set({ splashShown: true }),
}));

/** The design's `toast(m)`. */
export const toast = (msg: string) => useSession.setState({ toast: { msg, key: Date.now() } });
