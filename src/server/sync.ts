import { z } from "zod/v4";

import { DISEASE_IDS, OTHER_PLANT_IDS } from "@/i18n/catalog";
import { HttpError } from "./http";
import type { CleanImage } from "./image";
import { getStore } from "./store";

/** Profile as the app stores it (`src/state/profile.ts`). */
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

const Disease = z.enum(DISEASE_IDS);
const Sure = z.enum(["not_sure", "fairly_sure", "sure"]);
const Expert = z.enum(["sprout", "hat", "leaf"]);
const Text = z.string().max(600);

/** What a saved check holds, so it can be shown again. Checked against the disease list like a live answer. */
const LeafResult = z.object({
  kind: z.literal("leaf"),
  first: z.union([
    z.object({ recognized: z.literal(false) }),
    z.object({ recognized: z.literal(true), diseaseId: Disease, healthy: z.boolean(), confidence: z.number().min(0).max(1), sureness: Sure }),
  ]),
  opinions: z.array(z.object({ expert: Expert, round: z.union([z.literal(1), z.literal(2)]), diseaseId: Disease, message: Text, sureness: Sure, changed: z.boolean(), offList: z.boolean().optional() })).max(6),
  verdict: z.object({
    diseaseId: Disease,
    sureness: Sure,
    score: z.number().min(0).max(10),
    decision: Text,
    steps: z.array(z.string().max(200)).length(3),
    agree: z.number().int().min(0).max(3),
    voters: z.number().int().min(0).max(3),
    replacesFirst: z.boolean(),
    offList: z.boolean().optional(),
    plant: z.enum(OTHER_PLANT_IDS).optional(),
  }),
});
const FieldResult = z.object({
  kind: z.literal("field"),
  weeds: z.array(z.object({ label: z.string().max(60).nullable(), x: z.number(), y: z.number(), w: z.number(), h: z.number() })).max(12),
});

export const CheckInput = z.object({
  /** Made on the phone so a retry never saves the same check twice. */
  id: z.uuid(),
  ts: z.number().int().positive(),
  result: z.discriminatedUnion("kind", [LeafResult, FieldResult]),
});
export type Check = z.infer<typeof CheckInput>;

/** Signed photo links last ten minutes; the app asks again on the next sync. */
const PHOTO_URL_TTL = 600;

/** Everything saved for this device: profile and checks (newest first) with short-lived photo links. */
export async function loadAll(deviceId: string) {
  const store = getStore();
  const [profile, rows] = await Promise.all([store.getProfile(deviceId), store.listChecks(deviceId)]);
  const urls = await store.signPhotos(
    rows.flatMap((r) => (r.photoPath ? [r.photoPath] : [])),
    PHOTO_URL_TTL,
  );
  return {
    profile: profile ? { ...profile.data, updatedAt: profile.updatedAt } : null,
    checks: rows.map((r) => ({ id: r.id, ts: r.ts, result: r.result, photoUrl: r.photoPath ? (urls.get(r.photoPath) ?? null) : null })),
  };
}

export async function saveProfile(deviceId: string, profile: Profile) {
  await getStore().putProfile(deviceId, profile);
}

/** Save one check, storing its cleaned photo first. Saving the same id again replaces it. */
export async function saveCheck(deviceId: string, check: Check, photo: CleanImage | null) {
  const store = getStore();
  // A check id belongs to exactly one device; refuse to overwrite someone else's.
  const owner = await store.checkOwner(check.id);
  if (owner && owner !== deviceId) throw new HttpError(409, "Check id already used");

  let photoPath: string | null = null;
  if (photo) {
    photoPath = `${deviceId}/${check.id}.jpg`;
    await store.putPhoto(photoPath, photo.bytes);
  }
  await store.upsertCheck({ id: check.id, deviceId, kind: check.result.kind, ts: check.ts, result: check.result, photoPath });
}

/** "Clear my checks": remove every check and its photo for this device. */
export async function clearChecks(deviceId: string) {
  const store = getStore();
  await store.removePhotos(await store.deleteChecks(deviceId));
}
