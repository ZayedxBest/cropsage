import { z } from "zod/v4";

import { HttpError } from "./http";
import type { Image } from "./providers/types";
import { db, must, PHOTO_BUCKET } from "./supabase";

/** Profile as the app stores it (`src/state/profile.ts`). Kept loose so app-side additions don't break sync. */
export const ProfileInput = z.object({
  name: z.string().max(80),
  farm: z.string().max(120),
  crops: z.array(z.string().max(40)).max(30),
  customCrops: z.array(z.string().max(40)).max(30),
  farmTypes: z.array(z.string().max(40)).max(10),
  farmOther: z.string().max(120),
  focus: z.array(z.string().max(40)).max(10),
});
export type Profile = z.infer<typeof ProfileInput>;

const MAX_RESULT_BYTES = 100_000;

export const CheckInput = z.object({
  /** Made on the phone so a retry never saves the same check twice. */
  id: z.uuid(),
  kind: z.enum(["leaf", "field"]),
  ts: z.number().int().positive(),
  /** Whatever the app needs to show the check again: the AI answer, debate and steps. */
  result: z.record(z.string(), z.unknown()).refine((r) => JSON.stringify(r).length <= MAX_RESULT_BYTES, "Result is too large"),
});
export type Check = z.infer<typeof CheckInput>;

type CheckRow = { id: string; kind: "leaf" | "field"; ts: number; result: Record<string, unknown>; photo_path: string | null };

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
/** Signed photo links last a day; the app asks again on the next sync. */
const PHOTO_URL_TTL = 60 * 60 * 24;

/** Everything saved for this device: profile and checks (newest first) with short-lived photo links. */
export async function loadAll(deviceId: string) {
  const [profile, checks] = await Promise.all([
    db().from("profiles").select("data, updated_at").eq("device_id", deviceId).maybeSingle(),
    db().from("checks").select("id, kind, ts, result, photo_path").eq("device_id", deviceId).order("ts", { ascending: false }).limit(500),
  ]);
  const p = must(profile) as { data: Profile; updated_at: string } | null;
  const rows = (must(checks) ?? []) as CheckRow[];

  const paths = rows.flatMap((r) => (r.photo_path ? [r.photo_path] : []));
  const urls = new Map<string, string>();
  if (paths.length) {
    const signed = must(await db().storage.from(PHOTO_BUCKET).createSignedUrls(paths, PHOTO_URL_TTL));
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }

  return {
    profile: p ? { ...p.data, updatedAt: p.updated_at } : null,
    checks: rows.map((r) => ({ id: r.id, kind: r.kind, ts: r.ts, result: r.result, photoUrl: r.photo_path ? (urls.get(r.photo_path) ?? null) : null })),
  };
}

export async function saveProfile(deviceId: string, profile: Profile) {
  must(await db().from("profiles").upsert({ device_id: deviceId, data: profile, updated_at: new Date().toISOString() }));
}

/** Save one check, uploading its photo first when there is one. Saving the same id again replaces it. */
export async function saveCheck(deviceId: string, check: Check, photo: Image | null) {
  let photoPath: string | null = null;
  if (photo) {
    photoPath = `${deviceId}/${check.id}.${EXT[photo.mimeType]}`;
    const bytes = Uint8Array.from(atob(photo.data), (ch) => ch.charCodeAt(0));
    must(await db().storage.from(PHOTO_BUCKET).upload(photoPath, bytes, { contentType: photo.mimeType, upsert: true }));
  }

  // A check id belongs to exactly one device; refuse to overwrite someone else's.
  const existing = must(await db().from("checks").select("device_id").eq("id", check.id).maybeSingle()) as { device_id: string } | null;
  if (existing && existing.device_id !== deviceId) throw new HttpError(409, "Check id already used");

  must(
    await db()
      .from("checks")
      .upsert({ id: check.id, device_id: deviceId, kind: check.kind, ts: check.ts, result: check.result, ...(photoPath ? { photo_path: photoPath } : null) }),
  );
}

/** "Clear my checks": remove every check and its photo for this device. */
export async function clearChecks(deviceId: string) {
  const rows = must(await db().from("checks").select("photo_path").eq("device_id", deviceId)) as { photo_path: string | null }[];
  const paths = rows.flatMap((r) => (r.photo_path ? [r.photo_path] : []));
  if (paths.length) must(await db().storage.from(PHOTO_BUCKET).remove(paths));
  must(await db().from("checks").delete().eq("device_id", deviceId));
}
