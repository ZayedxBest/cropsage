import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { env } from "../env";
import type { CheckRow, Store } from "./types";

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
