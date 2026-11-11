import type { CaptureRequestRow, CaptureRow, CheckRow, DebateRow, RoverRow, Store } from "./types";

/**
 * In-memory store for mock mode (MOCK_STORAGE=1). Data lives only as long as the server process,
 * which is fine for running the app without Supabase. Never use in production.
 */
export function memoryStore(): Store {
  const devices = new Map<string, { id: string; recoveryLookup: string; recoveryHash: string }>();
  const tokens = new Map<string, { deviceId: string; hash: string }>();
  const profiles = new Map<string, { data: Record<string, unknown>; updatedAt: string }>();
  const checks = new Map<string, CheckRow>();
  const photos = new Map<string, Uint8Array>();
  const counters = new Map<string, { count: number; start: number }>();
  const debates = new Map<string, DebateRow & { updatedAt: number }>();
  const pending = new Map<string, { deviceId: string; created: number; png: Uint8Array }>();
  const rovers = new Map<string, RoverRow>();
  const pairCodes = new Map<string, { hash: string; roverId: string; expires: number }>();
  const links = new Map<string, string>();
  const requests = new Map<string, CaptureRequestRow>();
  const captures = new Map<string, CaptureRow>();
  // Copies, so a caller changing a row it got doesn't change the store behind its back.
  const copy = <T>(v: T): T => structuredClone(v);

  const live = (key: string, windowSeconds: number) => {
    const c = counters.get(key);
    return c && Date.now() - c.start < windowSeconds * 1000 ? c : null;
  };

  return {
    async createDevice(recoveryLookup, recoveryHash) {
      const id = crypto.randomUUID();
      devices.set(id, { id, recoveryLookup, recoveryHash });
      return id;
    },
    async findDeviceByRecovery(lookup) {
      for (const d of devices.values()) if (d.recoveryLookup === lookup) return { id: d.id, recoveryHash: d.recoveryHash };
      return null;
    },
    async addToken(deviceId, lookup, hash) {
      tokens.set(lookup, { deviceId, hash });
    },
    async findToken(lookup) {
      return tokens.get(lookup) ?? null;
    },
    async touchDevice() {},

    async getProfile(deviceId) {
      return profiles.get(deviceId) ?? null;
    },
    async putProfile(deviceId, data) {
      profiles.set(deviceId, { data, updatedAt: new Date().toISOString() });
    },

    async listChecks(deviceId) {
      return [...checks.values()].filter((c) => c.deviceId === deviceId).sort((a, b) => b.ts - a.ts);
    },
    async checkOwner(id) {
      return checks.get(id)?.deviceId ?? null;
    },
    async upsertCheck(row) {
      const prev = checks.get(row.id);
      checks.set(row.id, { ...row, photoPath: row.photoPath ?? prev?.photoPath ?? null, overlayPath: row.overlayPath ?? prev?.overlayPath ?? null });
    },
    async deleteChecks(deviceId) {
      const paths: string[] = [];
      for (const [id, c] of checks) {
        if (c.deviceId !== deviceId) continue;
        if (c.photoPath) paths.push(c.photoPath);
        if (c.overlayPath) paths.push(c.overlayPath);
        checks.delete(id);
      }
      return paths;
    },

    async putPhoto(path, bytes) {
      photos.set(path, bytes);
    },
    // Mock mode has no file server, so photos come back inline. They are still only sent to their owner.
    async signPhotos(paths) {
      const out = new Map<string, string>();
      for (const p of paths) {
        const bytes = photos.get(p);
        if (!bytes) continue;
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        out.set(p, `data:${p.endsWith(".png") ? "image/png" : "image/jpeg"};base64,${btoa(bin)}`);
      }
      return out;
    },
    async removePhotos(paths) {
      for (const p of paths) photos.delete(p);
    },

    async putPendingOverlay(id, deviceId, png) {
      pending.set(id, { deviceId, created: Date.now(), png });
    },
    async claimPendingOverlay(id, deviceId, notBefore, toPath) {
      const p = pending.get(id);
      if (!p || p.deviceId !== deviceId || p.created < notBefore.getTime()) return false;
      pending.delete(id);
      photos.set(toPath, p.png);
      return true;
    },
    async signPendingOverlay(id, deviceId) {
      const p = pending.get(id);
      if (!p || p.deviceId !== deviceId) return null;
      let bin = "";
      for (let i = 0; i < p.png.length; i += 0x8000) bin += String.fromCharCode(...p.png.subarray(i, i + 0x8000));
      return `data:image/png;base64,${btoa(bin)}`;
    },
    async prunePendingOverlays(which) {
      for (const [id, p] of pending) {
        if ("before" in which ? p.created < which.before.getTime() : p.deviceId === which.deviceId) pending.delete(id);
      }
    },

    async roverSeen(id, info) {
      rovers.set(id, { id, lastSeen: Date.now(), info: copy(info) });
    },
    async getRover(id) {
      const r = rovers.get(id);
      return r ? copy(r) : null;
    },
    async putPairCode(lookup, hash, roverId, expiresAt) {
      pairCodes.set(lookup, { hash, roverId, expires: expiresAt.getTime() });
    },
    async takePairCode(lookup) {
      const p = pairCodes.get(lookup);
      if (!p) return null;
      pairCodes.delete(lookup);
      return p.expires > Date.now() ? { hash: p.hash, roverId: p.roverId } : null;
    },
    async linkDevice(deviceId, roverId) {
      links.set(deviceId, roverId);
    },
    async linkedRover(deviceId) {
      return links.get(deviceId) ?? null;
    },
    async addCaptureRequest(row) {
      requests.set(row.id, copy(row));
    },
    async takeCaptureRequest(roverId, notBefore) {
      const next = [...requests.values()]
        .filter((r) => r.roverId === roverId && r.status === "pending" && r.createdAt >= notBefore.getTime())
        .sort((a, b) => a.createdAt - b.createdAt)[0];
      if (!next) return null;
      next.status = "taken";
      return copy(next);
    },
    async getCaptureRequest(id) {
      const r = requests.get(id);
      return r ? copy(r) : null;
    },
    async finishCaptureRequest(id, status, captureId) {
      const r = requests.get(id);
      if (r) Object.assign(r, { status, captureId });
    },
    async openCaptureRequests(roverId, notBefore) {
      return [...requests.values()]
        .filter((r) => r.roverId === roverId && (r.status === "pending" || r.status === "taken") && r.createdAt >= notBefore.getTime())
        .map(copy);
    },
    async insertCapture(row) {
      if (captures.has(row.id)) return false;
      captures.set(row.id, copy(row));
      return true;
    },
    async updateCapture(row) {
      captures.set(row.id, copy(row));
    },
    async getCapture(id) {
      const c = captures.get(id);
      return c ? copy(c) : null;
    },
    async listCaptures(roverId, limit) {
      return [...captures.values()]
        .filter((c) => c.roverId === roverId)
        .sort((a, b) => b.ts - a.ts)
        .slice(0, limit)
        .map(copy);
    },

    async saveDebate(r) {
      debates.set(r.id, { ...r, events: [...r.events], updatedAt: Date.now() });
    },
    async getDebate(id) {
      return debates.get(id) ?? null;
    },
    async pruneDebates(before) {
      for (const [id, d] of debates) if (d.updatedAt < before.getTime()) debates.delete(id);
    },

    async bump(key, windowSeconds) {
      const c = live(key, windowSeconds);
      const next = c ? { count: c.count + 1, start: c.start } : { count: 1, start: Date.now() };
      counters.set(key, next);
      return next.count;
    },
    async peek(key, windowSeconds) {
      return live(key, windowSeconds)?.count ?? 0;
    },
  };
}
