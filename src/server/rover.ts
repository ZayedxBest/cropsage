import { runTask } from "expo-server";
import { z } from "zod/v4";

import { digest, randomCode, safeEqual } from "./auth";
import { firstAnswer } from "./basemodel";
import { env } from "./env";
import { clientIp, HttpError } from "./http";
import { cleanJpeg, cleanOverlay, type CleanImage } from "./image";
import { getStore } from "./store";
import type { CapturePart, CaptureRequestRow, CaptureRow } from "./store/types";
import { Trace } from "./trace";
import { findWeeds } from "./weeds";

/**
 * CropSager, step 1: the rover's two ZED Mini cameras.
 *
 * The rover (rover/ in this repo, on the Jetson) only makes outgoing requests, authenticated with
 * ROVER_TOKEN: a heartbeat every 10 s, a long poll for "Take photos" requests, and photo uploads.
 * Each uploaded pair is cleaned like a phone photo, stored, and analysed in the background: the weed
 * photo by our weed service (as /api/weeds), the leaf photo by the base model (as /api/diagnose).
 * The debate is never started here; the farmer starts it from the result, as usual.
 *
 * Phones only see a rover after linking to it with a one-time code the rover prints, so an
 * anonymous phone with the app can't watch the rover or make it take photos.
 *
 * Not in step 1: driving, AprilTags, stop-and-shoot and reports. They will start from the same
 * captures (`source` can grow a "drive" value, and a report would group captures by run).
 */

/** Seen within this long: online. Heartbeats come every 10 s, so this allows two to go missing. */
export const ONLINE_MS = 30_000;
/** A Take photos request the rover hasn't picked up by then is dropped (the phone shows it failed). */
const REQUEST_TTL_MS = 2 * 60_000;
/** Each photo as sent by the rover. ZED Mini frames at HD1080 are about 0.5-1.5 MB as JPEG. */
export const MAX_ROVER_PHOTO_BYTES = 8_000_000;
/** The whole multipart upload: two photos plus the form fields. */
const MAX_UPLOAD_BYTES = 2 * MAX_ROVER_PHOTO_BYTES + 64_000;
/** How long the rover's poll is held open waiting for a request. */
const POLL_HOLD_MS = 25_000;
const PAIR_CODE_TTL_MS = 10 * 60_000;
const PHOTO_URL_TTL = 600;

export const RoverId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, "rover id: lowercase letters, digits and dashes");

// ---------------------------------------------------------------------------------------------
// Rover side
// ---------------------------------------------------------------------------------------------

const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * `Authorization: Bearer <ROVER_TOKEN>`. Both sides are hashed first so the comparison is
 * constant time over equal-length values. Wrong tokens are counted per IP and locked out.
 */
export async function requireRover(request: Request): Promise<void> {
  const expected = env.roverToken();
  const store = getStore();
  const failKey = `rover_fail:${clientIp(request)}`;
  if ((await store.peek(failKey, 3600)) >= 30) throw new HttpError(429, "Too many wrong rover tokens. Try again later.", "locked_out");
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const ok = given.length > 0 && given.length <= 200 && safeEqual(await sha256(given), await sha256(expected));
  if (!ok) {
    await store.bump(failKey, 3600);
    throw new HttpError(401, "Wrong rover token", "auth");
  }
}

const CameraInfo = z.object({
  /** false: this role is not in the rover's config.yaml yet (e.g. the leaf camera before it arrives). */
  configured: z.boolean().default(true),
  ok: z.boolean(),
  serial: z.number().int().nonnegative().nullable().optional(),
  model: z.string().max(40).nullable().optional(),
  error: z.string().max(200).nullable().optional(),
});
export const HeartbeatInput = z.object({
  roverId: RoverId,
  cameras: z.object({ weed: CameraInfo, leaf: CameraInfo }),
  /** Captures waiting in the rover's local queue (uploads that failed and will be retried). */
  queued: z.number().int().nonnegative().max(100_000).default(0),
  version: z.string().max(40).optional(),
});

export async function heartbeat(input: z.infer<typeof HeartbeatInput>) {
  const { roverId, ...info } = input;
  await getStore().roverSeen(roverId, info);
}

/** The rover's long poll: a Take photos request, or null after about 25 s with none. */
export async function pollRequest(roverId: string, signal?: AbortSignal): Promise<{ id: string } | null> {
  const store = getStore();
  const until = Date.now() + POLL_HOLD_MS;
  while (!signal?.aborted) {
    const req = await store.takeCaptureRequest(roverId, new Date(Date.now() - REQUEST_TTL_MS));
    if (req) return { id: req.id };
    if (Date.now() >= until) return null;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

/** `python -m rover.pair`: a one-time code (10 minutes) to type on the phone. */
export async function newPairCode(roverId: string) {
  const plain = randomCode(8);
  const { lookup, hash } = await digest(`pair:${plain}`);
  await getStore().putPairCode(lookup, hash, roverId, new Date(Date.now() + PAIR_CODE_TTL_MS));
  return { code: `${plain.slice(0, 4)}-${plain.slice(4)}`, expiresInSeconds: PAIR_CODE_TTL_MS / 1000 };
}

const UploadFields = z.object({
  roverId: RoverId,
  captureId: z.uuid(),
  requestId: z.uuid().optional(),
  ts: z.coerce.number().int().positive().optional(),
  source: z.enum(["app", "rover"]).default("rover"),
  weedError: z.string().max(200).optional(),
  leafError: z.string().max(200).optional(),
});

/** Read at most `max` bytes of the body; larger uploads are refused before they are buffered. */
async function readLimited(request: Request, max: number): Promise<Uint8Array> {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > max) throw new HttpError(413, "Upload is too large");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Upload is empty");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel().catch(() => {});
      throw new HttpError(413, "Upload is too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

/** The server's (undici) FormData; the global type in this project is React Native's, which lacks these. */
type Form = { get(name: string): string | Blob | null; entries(): IterableIterator<[string, string | Blob]> };

async function readPhoto(form: Form, name: "weed" | "leaf"): Promise<CleanImage | null> {
  const file = form.get(name);
  if (file === null) return null;
  if (typeof file === "string") throw new HttpError(400, `${name} must be a file`);
  if (file.size > MAX_ROVER_PHOTO_BYTES) throw new HttpError(413, `The ${name} photo is too large`);
  // Real type from the bytes, then decoded and re-encoded: no EXIF or anything else from the camera.
  return cleanJpeg(new Uint8Array(await file.arrayBuffer()), MAX_ROVER_PHOTO_BYTES);
}

/** No photo and no error: that camera is not set up on the rover yet (the app says "not connected"). */
const part = (path: string | null, error: string | undefined): CapturePart => ({
  status: path ? "uploaded" : "missing",
  path,
  error: path ? null : (error ?? null),
  result: null,
});

/**
 * Photos from the rover: one or two (weed, leaf). A photo is missing when its camera failed (the rover
 * says which in weedError / leafError) or is not set up (no error). A retried upload of the same capture id changes nothing.
 */
export async function uploadCapture(request: Request): Promise<{ id: string; duplicate: boolean }> {
  const body = await readLimited(request, MAX_UPLOAD_BYTES);
  let form: Form;
  try {
    form = (await new Response(body as BodyInit, { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData()) as unknown as Form;
  } catch {
    throw new HttpError(400, "Upload must be multipart/form-data");
  }
  const fields = UploadFields.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!fields.success) throw new HttpError(400, `Invalid upload: ${z.prettifyError(fields.error)}`);
  const f = fields.data;

  const store = getStore();
  if (await store.getCapture(f.captureId)) return { id: f.captureId, duplicate: true };

  const [weedImg, leafImg] = [await readPhoto(form, "weed"), await readPhoto(form, "leaf")];
  const base = `rover/${f.roverId}/${f.captureId}`;
  const weedPath = weedImg ? `${base}.weed.jpg` : null;
  const leafPath = leafImg ? `${base}.leaf.jpg` : null;
  if (weedImg && weedPath) await store.putPhoto(weedPath, weedImg.bytes, "image/jpeg");
  if (leafImg && leafPath) await store.putPhoto(leafPath, leafImg.bytes, "image/jpeg");

  // The Jetson may have no network time; trust its clock only when it is close to ours.
  const now = Date.now();
  const ts = f.ts && Math.abs(f.ts - now) < 86_400_000 ? f.ts : now;
  const request_ = f.requestId ? await store.getCaptureRequest(f.requestId) : null;
  const requestId = request_ && request_.roverId === f.roverId ? request_.id : null;
  const row: CaptureRow = {
    id: f.captureId,
    roverId: f.roverId,
    ts,
    source: requestId ? "app" : f.source,
    requestId,
    weed: { ...part(weedPath, f.weedError), overlayPath: null },
    leaf: part(leafPath, f.leafError),
  };

  // The rover's own daily cap; phones' limits are untouched.
  const day = new Date().toISOString().slice(0, 10);
  const overCap = (weedImg || leafImg) && (await store.bump(`use:rover:${f.roverId}:${day}`, 86400)) > env.limits.roverCapturesPerDay();
  if (overCap) {
    for (const p of [row.weed, row.leaf]) if (p.status === "uploaded") Object.assign(p, { status: "failed", error: "Daily limit for the rover reached" });
  }

  if (!(await store.insertCapture(row))) return { id: row.id, duplicate: true };
  if (requestId) await store.finishCaptureRequest(requestId, weedImg || leafImg ? "done" : "failed", row.id);
  if (!overCap && (weedImg || leafImg)) runTask(() => analyse(row, weedImg, leafImg));
  return { id: row.id, duplicate: false };
}

/** Short, safe reason for a failed analysis (no internals). */
function reason(e: unknown): string {
  if (e instanceof HttpError) return e.code === "busy" ? "The weed check is busy" : e.message.slice(0, 120);
  if (e instanceof Error && e.name === "ModelError") return e.message.slice(0, 120);
  return "Analysis failed";
}

/**
 * Background: the weed photo through the weed service, the leaf photo through the base model, at
 * the same time. The row is written after each step so the app's list shows progress. Logs one
 * line like the API routes do.
 */
async function analyse(row: CaptureRow, weedImg: CleanImage | null, leafImg: CleanImage | null) {
  const store = getStore();
  const trace = new Trace(`ROVER analyse ${row.roverId}`);
  const save = () => store.updateCapture(row).catch((e) => console.error("capture update failed", e));
  if (weedImg) row.weed.status = "analysing";
  if (leafImg) row.leaf.status = "analysing";
  await save();

  const leaf = (async () => {
    if (!leafImg) return;
    try {
      row.leaf.result = await firstAnswer(leafImg, trace);
      row.leaf.status = "done";
    } catch (e) {
      console.error("rover leaf analysis failed", e instanceof Error ? e.message : e);
      Object.assign(row.leaf, { status: "failed", error: reason(e) });
    }
    await save();
  })();
  const weed = (async () => {
    if (!weedImg) return;
    try {
      const { overlay, ...scan } = await findWeeds(weedImg, trace);
      if (overlay) {
        try {
          const path = `rover/${row.roverId}/${row.id}.overlay.png`;
          await store.putPhoto(path, cleanOverlay(overlay), "image/png");
          row.weed.overlayPath = path;
        } catch (e) {
          // The result still shows, with boxes only.
          console.error("rover overlay store failed", e instanceof Error ? e.message : e);
        }
      }
      row.weed.result = scan;
      row.weed.status = "done";
    } catch (e) {
      console.error("rover weed analysis failed", e instanceof Error ? e.message : e);
      Object.assign(row.weed, { status: "failed", error: reason(e) });
    }
    await save();
  })();
  await Promise.all([leaf, weed]);
  trace.note(`capture weed=${row.weed.status} leaf=${row.leaf.status}`);
  trace.finish(200);
}

// ---------------------------------------------------------------------------------------------
// App side (device token, linked phones only)
// ---------------------------------------------------------------------------------------------

/** Link this phone to the rover that printed `code`. Wrong codes lock this phone out for an hour after 5. */
export async function linkWithCode(deviceId: string, code: string) {
  const store = getStore();
  const failKey = `rover_link_fail:${deviceId}`;
  if ((await store.peek(failKey, 3600)) >= 5) throw new HttpError(429, "Too many wrong codes. Try again later.", "locked_out");
  const plain = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const { lookup, hash } = await digest(`pair:${plain}`);
  const found = plain.length === 8 ? await store.takePairCode(lookup) : null;
  if (!found || !safeEqual(found.hash, hash)) {
    await store.bump(failKey, 3600);
    throw new HttpError(404, "That code didn't work", "bad_code");
  }
  await store.linkDevice(deviceId, found.roverId);
  return { roverId: found.roverId };
}

async function linkedRoverOf(deviceId: string): Promise<string> {
  const roverId = await getStore().linkedRover(deviceId);
  if (!roverId) throw new HttpError(403, "This phone is not linked to a rover", "not_linked");
  return roverId;
}

/** A capture as listed: statuses and results, without storage paths. */
const summary = (c: CaptureRow) => ({
  id: c.id,
  ts: c.ts,
  source: c.source,
  weed: { status: c.weed.status, error: c.weed.error, result: c.weed.result },
  leaf: { status: c.leaf.status, error: c.leaf.error, result: c.leaf.result },
});

const requestView = (r: CaptureRequestRow) => ({
  id: r.id,
  createdAt: r.createdAt,
  // Not picked up in time: the rover was offline or busy.
  status: r.status === "pending" && Date.now() - r.createdAt > REQUEST_TTL_MS ? ("failed" as const) : r.status,
  captureId: r.captureId,
});

/** The CropSager screen: rover status, open requests and the latest captures. */
export async function roverOverview(deviceId: string) {
  const store = getStore();
  const roverId = await store.linkedRover(deviceId);
  if (!roverId) return { linked: false as const };
  const [rover, captures, open] = await Promise.all([
    store.getRover(roverId),
    store.listCaptures(roverId, 30),
    store.openCaptureRequests(roverId, new Date(Date.now() - REQUEST_TTL_MS)),
  ]);
  return {
    linked: true as const,
    rover: {
      id: roverId,
      online: !!rover && Date.now() - rover.lastSeen < ONLINE_MS,
      lastSeen: rover?.lastSeen ?? null,
      cameras: (rover?.info as { cameras?: unknown } | undefined)?.cameras ?? null,
    },
    requests: open.map(requestView),
    captures: captures.map(summary),
  };
}

/** "Take photos": queue a request for the rover. Reuses an open one instead of stacking them. */
export async function requestCapture(deviceId: string) {
  const store = getStore();
  const roverId = await linkedRoverOf(deviceId);
  if ((await store.bump(`rover_req:${deviceId}`, 3600)) > env.limits.roverRequestsPerHour()) {
    throw new HttpError(429, "Too many requests. Try again later.", "daily_limit");
  }
  const rover = await store.getRover(roverId);
  if (!rover || Date.now() - rover.lastSeen >= ONLINE_MS) throw new HttpError(409, "The rover is offline", "offline");
  const open = await store.openCaptureRequests(roverId, new Date(Date.now() - REQUEST_TTL_MS));
  if (open[0]) return requestView(open[0]);
  const row: CaptureRequestRow = { id: crypto.randomUUID(), roverId, deviceId, createdAt: Date.now(), status: "pending", captureId: null };
  await store.addCaptureRequest(row);
  return requestView(row);
}

/** Progress of a Take photos request: pending → taken → done (with its capture id) or failed. */
export async function captureRequestStatus(deviceId: string, id: string) {
  const roverId = await linkedRoverOf(deviceId);
  const r = await getStore().getCaptureRequest(id);
  if (!r || r.roverId !== roverId) throw new HttpError(404, "No such request");
  return requestView(r);
}

/** One capture with 10-minute links to its photos and the weed overlay. */
export async function captureDetail(deviceId: string, id: string) {
  const store = getStore();
  const roverId = await linkedRoverOf(deviceId);
  const c = await store.getCapture(id);
  if (!c || c.roverId !== roverId) throw new HttpError(404, "No such capture");
  const paths = [c.weed.path, c.weed.overlayPath, c.leaf.path].filter((p): p is string => !!p);
  const urls = await store.signPhotos(paths, PHOTO_URL_TTL);
  const url = (p: string | null) => (p ? (urls.get(p) ?? null) : null);
  return {
    ...summary(c),
    weed: { ...summary(c).weed, photoUrl: url(c.weed.path), overlayUrl: url(c.weed.overlayPath) },
    leaf: { ...summary(c).leaf, photoUrl: url(c.leaf.path) },
  };
}
