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
