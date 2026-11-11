import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { env } from "../env";
import type { CaptureRequestRow, CaptureRow, CheckRow, Store } from "./types";

const BUCKET = "check-photos";
const pendingPath = (deviceId: string, id: string) => `pending/${deviceId}/${id}.png`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Throw on a Supabase error so routes return a 500 instead of half-written data. */
function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Supabase: ${res.error.message}`);
  return res.data;
}

type DbCheck = { id: string; device_id: string; kind: "leaf" | "field"; ts: number; result: Record<string, unknown>; photo_path: string | null; overlay_path: string | null };
const fromDb = (r: DbCheck): CheckRow => ({
  id: r.id,
  deviceId: r.device_id,
  kind: r.kind,
  ts: Number(r.ts),
  result: r.result,
  photoPath: r.photo_path,
  overlayPath: r.overlay_path,
});

type DbRequest = { id: string; rover_id: string; device_id: string; created_at: string; status: CaptureRequestRow["status"]; capture_id: string | null };
const requestFromDb = (r: DbRequest): CaptureRequestRow => ({
  id: r.id,
  roverId: r.rover_id,
  deviceId: r.device_id,
  createdAt: Date.parse(r.created_at),
  status: r.status,
  captureId: r.capture_id,
});
type DbCapture = { id: string; rover_id: string; ts: number; source: CaptureRow["source"]; request_id: string | null; weed: CaptureRow["weed"]; leaf: CaptureRow["leaf"] };
const captureFromDb = (r: DbCapture): CaptureRow => ({ id: r.id, roverId: r.rover_id, ts: Number(r.ts), source: r.source, requestId: r.request_id, weed: r.weed, leaf: r.leaf });
const captureToDb = (r: CaptureRow): DbCapture => ({ id: r.id, rover_id: r.roverId, ts: r.ts, source: r.source, request_id: r.requestId, weed: r.weed, leaf: r.leaf });
const REQUEST_COLS = "id, rover_id, device_id, created_at, status, capture_id";
const CAPTURE_COLS = "id, rover_id, ts, source, request_id, weed, leaf";

/** Supabase store, using the service-role key (server only; it bypasses row level security). */
export function supabaseStore(): Store {
  const db: SupabaseClient = createClient(env.supabaseUrl(), env.supabaseServiceKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async createDevice(recoveryLookup, recoveryHash) {
      const row = must(await db.from("devices").insert({ recovery_lookup: recoveryLookup, recovery_hash: recoveryHash }).select("id").single()) as { id: string };
      return row.id;
    },
    async findDeviceByRecovery(lookup) {
      const row = must(await db.from("devices").select("id, recovery_hash").eq("recovery_lookup", lookup).maybeSingle()) as { id: string; recovery_hash: string } | null;
      return row ? { id: row.id, recoveryHash: row.recovery_hash } : null;
    },
    async addToken(deviceId, lookup, hash) {
      must(await db.from("device_tokens").insert({ token_lookup: lookup, token_hash: hash, device_id: deviceId }));
    },
    async findToken(lookup) {
      const row = must(await db.from("device_tokens").select("device_id, token_hash").eq("token_lookup", lookup).maybeSingle()) as { device_id: string; token_hash: string } | null;
      return row ? { deviceId: row.device_id, hash: row.token_hash } : null;
    },
    async touchDevice(deviceId) {
      await db.from("devices").update({ last_seen_at: new Date().toISOString() }).eq("id", deviceId);
    },

    async getProfile(deviceId) {
      const row = must(await db.from("profiles").select("data, updated_at").eq("device_id", deviceId).maybeSingle()) as { data: Record<string, unknown>; updated_at: string } | null;
      return row ? { data: row.data, updatedAt: row.updated_at } : null;
    },
    async putProfile(deviceId, data) {
      must(await db.from("profiles").upsert({ device_id: deviceId, data, updated_at: new Date().toISOString() }));
    },

    async listChecks(deviceId) {
      const rows = must(await db.from("checks").select("id, device_id, kind, ts, result, photo_path, overlay_path").eq("device_id", deviceId).order("ts", { ascending: false }).limit(500)) as DbCheck[];
      return rows.map(fromDb);
    },
    async checkOwner(id) {
      const row = must(await db.from("checks").select("device_id").eq("id", id).maybeSingle()) as { device_id: string } | null;
      return row?.device_id ?? null;
    },
    async upsertCheck(r) {
      must(
        await db.from("checks").upsert({
          id: r.id,
          device_id: r.deviceId,
          kind: r.kind,
          ts: r.ts,
          result: r.result,
          ...(r.photoPath ? { photo_path: r.photoPath } : null),
          ...(r.overlayPath ? { overlay_path: r.overlayPath } : null),
        }),
      );
    },
    async deleteChecks(deviceId) {
      const rows = must(await db.from("checks").delete().eq("device_id", deviceId).select("photo_path, overlay_path")) as {
        photo_path: string | null;
        overlay_path: string | null;
      }[];
      return rows.flatMap((r) => [r.photo_path, r.overlay_path].filter((p): p is string => !!p));
    },

    async putPhoto(path, bytes, contentType) {
      must(await db.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: true }));
    },
    async signPhotos(paths, ttlSeconds) {
      const out = new Map<string, string>();
      if (!paths.length) return out;
      const signed = must(await db.storage.from(BUCKET).createSignedUrls(paths, ttlSeconds));
      for (const s of signed ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
      return out;
    },
    async removePhotos(paths) {
      if (paths.length) must(await db.storage.from(BUCKET).remove(paths));
    },

    async putPendingOverlay(id, deviceId, png) {
      must(await db.storage.from(BUCKET).upload(pendingPath(deviceId, id), png, { contentType: "image/png", upsert: false }));
      must(await db.from("pending_overlays").insert({ id, device_id: deviceId }));
    },
    async claimPendingOverlay(id, deviceId, notBefore, toPath) {
      if (!UUID.test(id)) return false;
      // Deleting the row is the claim: only one save can take it.
      const rows = must(
        await db.from("pending_overlays").delete().eq("id", id).eq("device_id", deviceId).gte("created_at", notBefore.toISOString()).select("id"),
      ) as { id: string }[];
      if (!rows.length) return false;
      must(await db.storage.from(BUCKET).move(pendingPath(deviceId, id), toPath));
      return true;
    },
    async signPendingOverlay(id, deviceId, ttlSeconds) {
      if (!UUID.test(id)) return null;
      const signed = must(await db.storage.from(BUCKET).createSignedUrl(pendingPath(deviceId, id), ttlSeconds));
      return signed?.signedUrl ?? null;
    },
    async prunePendingOverlays(which) {
      let q = db.from("pending_overlays").select("id, device_id").limit(500);
      q = "before" in which ? q.lt("created_at", which.before.toISOString()) : q.eq("device_id", which.deviceId);
      const rows = must(await q) as { id: string; device_id: string }[];
      if (!rows.length) return;
      // Files first: a row without its file is harmless, a file without its row would never be removed.
      must(await db.storage.from(BUCKET).remove(rows.map((r) => pendingPath(r.device_id, r.id))));
      must(await db.from("pending_overlays").delete().in("id", rows.map((r) => r.id)));
    },

    async roverSeen(id, info) {
      must(await db.from("rovers").upsert({ id, last_seen_at: new Date().toISOString(), info }));
    },
    async getRover(id) {
      const row = must(await db.from("rovers").select("id, last_seen_at, info").eq("id", id).maybeSingle()) as { id: string; last_seen_at: string; info: Record<string, unknown> } | null;
      return row ? { id: row.id, lastSeen: Date.parse(row.last_seen_at), info: row.info ?? {} } : null;
    },
    async putPairCode(lookup, hash, roverId, expiresAt) {
      must(await db.from("rover_pair_codes").upsert({ lookup, hash, rover_id: roverId, expires_at: expiresAt.toISOString() }));
    },
    async takePairCode(lookup) {
      // Deleting is the take: a code works once.
      const rows = must(await db.from("rover_pair_codes").delete().eq("lookup", lookup).select("hash, rover_id, expires_at")) as { hash: string; rover_id: string; expires_at: string }[];
      const row = rows[0];
      return row && Date.parse(row.expires_at) > Date.now() ? { hash: row.hash, roverId: row.rover_id } : null;
    },
    async linkDevice(deviceId, roverId) {
      must(await db.from("rover_links").upsert({ device_id: deviceId, rover_id: roverId }));
    },
    async linkedRover(deviceId) {
      const row = must(await db.from("rover_links").select("rover_id").eq("device_id", deviceId).maybeSingle()) as { rover_id: string } | null;
      return row?.rover_id ?? null;
    },
    async addCaptureRequest(r) {
      must(await db.from("capture_requests").insert({ id: r.id, rover_id: r.roverId, device_id: r.deviceId, created_at: new Date(r.createdAt).toISOString(), status: r.status, capture_id: r.captureId }));
    },
    async takeCaptureRequest(roverId, notBefore) {
      // Try the oldest few; the conditional update makes sure only one poll takes each.
      const rows = must(
        await db.from("capture_requests").select("id").eq("rover_id", roverId).eq("status", "pending").gte("created_at", notBefore.toISOString()).order("created_at").limit(3),
      ) as { id: string }[];
      for (const { id } of rows) {
        const taken = must(await db.from("capture_requests").update({ status: "taken" }).eq("id", id).eq("status", "pending").select(REQUEST_COLS)) as DbRequest[];
        if (taken[0]) return requestFromDb(taken[0]);
      }
      return null;
    },
    async getCaptureRequest(id) {
      if (!UUID.test(id)) return null;
      const row = must(await db.from("capture_requests").select(REQUEST_COLS).eq("id", id).maybeSingle()) as DbRequest | null;
      return row ? requestFromDb(row) : null;
    },
    async finishCaptureRequest(id, status, captureId) {
      if (!UUID.test(id)) return;
      must(await db.from("capture_requests").update({ status, capture_id: captureId }).eq("id", id));
    },
    async openCaptureRequests(roverId, notBefore) {
      const rows = must(
        await db.from("capture_requests").select(REQUEST_COLS).eq("rover_id", roverId).in("status", ["pending", "taken"]).gte("created_at", notBefore.toISOString()),
      ) as DbRequest[];
      return rows.map(requestFromDb);
    },
    async insertCapture(r) {
      const res = await db.from("captures").insert(captureToDb(r));
      if (res.error?.code === "23505") return false; // already there: a retried upload
      must(res);
      return true;
    },
    async updateCapture(r) {
      must(await db.from("captures").update(captureToDb(r)).eq("id", r.id));
    },
    async getCapture(id) {
      if (!UUID.test(id)) return null;
      const row = must(await db.from("captures").select(CAPTURE_COLS).eq("id", id).maybeSingle()) as DbCapture | null;
      return row ? captureFromDb(row) : null;
    },
    async listCaptures(roverId, limit) {
      const rows = must(await db.from("captures").select(CAPTURE_COLS).eq("rover_id", roverId).order("ts", { ascending: false }).limit(limit)) as DbCapture[];
      return rows.map(captureFromDb);
    },

    async saveDebate(r) {
      must(await db.from("debates").upsert({ id: r.id, device_id: r.deviceId, events: r.events, done: r.done, updated_at: new Date().toISOString() }));
    },
    async getDebate(id) {
      if (!UUID.test(id)) return null;
      const row = must(await db.from("debates").select("id, device_id, events, done, updated_at").eq("id", id).maybeSingle()) as
        | { id: string; device_id: string; events: unknown[]; done: boolean; updated_at: string }
        | null;
      return row ? { id: row.id, deviceId: row.device_id, events: row.events, done: row.done, updatedAt: Date.parse(row.updated_at) } : null;
    },
    async pruneDebates(before) {
      must(await db.from("debates").delete().lt("updated_at", before.toISOString()));
    },

    async bump(key, windowSeconds) {
      return must(await db.rpc("bump_counter", { p_key: key, p_window_seconds: windowSeconds })) as number;
    },
    async peek(key, windowSeconds) {
      return must(await db.rpc("peek_counter", { p_key: key, p_window_seconds: windowSeconds })) as number;
    },
  };
}
