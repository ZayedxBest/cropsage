export type CheckRow = {
  id: string;
  deviceId: string;
  kind: "leaf" | "field";
  ts: number;
  result: Record<string, unknown>;
  photoPath: string | null;
  /** Weed checks: the weed service's overlay of the plant masks (PNG). */
  overlayPath: string | null;
};

/** A debate's progress, saved so any server instance can serve a reconnecting phone. */
export type DebateRow = { id: string; deviceId: string; events: unknown[]; done: boolean };

/** One of a capture's two photos and what became of it. */
export type CapturePhotoStatus = "missing" | "uploaded" | "analysing" | "done" | "failed";
export type CapturePart = {
  status: CapturePhotoStatus;
  /** Storage path of the cleaned JPEG, or null if the camera failed. */
  path: string | null;
  /** Short reason when the camera or the analysis failed (never photo data or secrets). */
  error: string | null;
  /** The analysis result (leaf: the first answer; weed: the weed scan without its overlay). */
  result: Record<string, unknown> | null;
};

/** One photo pair from the CropSager rover. */
export type CaptureRow = {
  id: string;
  roverId: string;
  /** When the rover took it (ms). */
  ts: number;
  /** "app": the Take photos button; "rover": taken on the car. */
  source: "app" | "rover";
  requestId: string | null;
  weed: CapturePart & { overlayPath: string | null };
  leaf: CapturePart;
};

/** A Take photos request from a phone, waiting for the rover to pick it up. */
export type CaptureRequestRow = {
  id: string;
  roverId: string;
  deviceId: string;
  createdAt: number;
  status: "pending" | "taken" | "done" | "failed";
  captureId: string | null;
};

export type RoverRow = { id: string; lastSeen: number; info: Record<string, unknown> };

/** Where devices, profiles, checks, photos and rate-limit counters live (Supabase, or memory in mock mode). */
export interface Store {
  createDevice(recoveryLookup: string, recoveryHash: string): Promise<string>;
  findDeviceByRecovery(recoveryLookup: string): Promise<{ id: string; recoveryHash: string } | null>;
  addToken(deviceId: string, lookup: string, hash: string): Promise<void>;
  findToken(lookup: string): Promise<{ deviceId: string; hash: string } | null>;
  touchDevice(deviceId: string): Promise<void>;

  getProfile(deviceId: string): Promise<{ data: Record<string, unknown>; updatedAt: string } | null>;
  putProfile(deviceId: string, data: Record<string, unknown>): Promise<void>;

  listChecks(deviceId: string): Promise<CheckRow[]>;
  checkOwner(checkId: string): Promise<string | null>;
  upsertCheck(row: CheckRow): Promise<void>;
  /** Deletes every check for the device and returns their photo and overlay paths. */
  deleteChecks(deviceId: string): Promise<string[]>;

  putPhoto(path: string, bytes: Uint8Array, contentType: "image/jpeg" | "image/png"): Promise<void>;
  /** Short-lived links to private photos. */
  signPhotos(paths: string[], ttlSeconds: number): Promise<Map<string, string>>;
  removePhotos(paths: string[]): Promise<void>;

  /** A weed overlay waiting for Save, at `pending/<device_id>/<id>.png`. */
  putPendingOverlay(id: string, deviceId: string, png: Uint8Array): Promise<void>;
  /**
   * Takes this device's pending overlay if it was made after `notBefore`, and moves it to `toPath`.
   * False if there is none (wrong device, expired, already taken).
   */
  claimPendingOverlay(id: string, deviceId: string, notBefore: Date, toPath: string): Promise<boolean>;
  /** A short-lived link to this device's pending overlay, or null if there is none. */
  signPendingOverlay(id: string, deviceId: string, ttlSeconds: number): Promise<string | null>;
  /** Removes pending overlays made before `before`, or every one of a device's. */
  prunePendingOverlays(which: { before: Date } | { deviceId: string }): Promise<void>;

  // ---- CropSager rover ----
  /** Heartbeat: the rover is alive; `info` is its camera status. */
  roverSeen(roverId: string, info: Record<string, unknown>): Promise<void>;
  getRover(roverId: string): Promise<RoverRow | null>;
  /** One-time pairing code (stored as lookup + hash like recovery codes), valid until `expiresAt`. */
  putPairCode(lookup: string, hash: string, roverId: string, expiresAt: Date): Promise<void>;
  /** Removes and returns the code if it has not expired. */
  takePairCode(lookup: string): Promise<{ hash: string; roverId: string } | null>;
  linkDevice(deviceId: string, roverId: string): Promise<void>;
  /** The rover this phone is linked to, or null. */
  linkedRover(deviceId: string): Promise<string | null>;
  addCaptureRequest(row: CaptureRequestRow): Promise<void>;
  /** The oldest pending request made after `notBefore`, marked taken so no second poll gets it. */
  takeCaptureRequest(roverId: string, notBefore: Date): Promise<CaptureRequestRow | null>;
  getCaptureRequest(id: string): Promise<CaptureRequestRow | null>;
  finishCaptureRequest(id: string, status: "done" | "failed", captureId: string | null): Promise<void>;
  /** Pending or taken requests for this rover made after `notBefore`. */
  openCaptureRequests(roverId: string, notBefore: Date): Promise<CaptureRequestRow[]>;
  /** Creates the capture. False if one with this id already exists (a retried upload). */
  insertCapture(row: CaptureRow): Promise<boolean>;
  updateCapture(row: CaptureRow): Promise<void>;
  getCapture(id: string): Promise<CaptureRow | null>;
  /** Newest first. */
  listCaptures(roverId: string, limit: number): Promise<CaptureRow[]>;

  /** Creates or replaces the debate's saved progress. */
  saveDebate(row: DebateRow): Promise<void>;
  getDebate(id: string): Promise<(DebateRow & { updatedAt: number }) | null>;
  /** Removes debates last updated before `before`. */
  pruneDebates(before: Date): Promise<void>;

  /** Fixed-window counter: adds one and returns the count in the current window. */
  bump(key: string, windowSeconds: number): Promise<number>;
  /** Count in the current window without adding. */
  peek(key: string, windowSeconds: number): Promise<number>;
}
