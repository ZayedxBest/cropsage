import { z } from "zod/v4";

import { isWeedId, WEED_STAGES, type WeedId, type WeedStage } from "@/i18n/catalog";
import { env } from "./env";
import { HttpError } from "./http";
import type { CleanImage } from "./image";
import { ModelError } from "./llm";
import type { Trace } from "./trace";

/**
 * Our weed service (weed-vlm-service 2.x, answer format `schema_version` "2"; see its docs/INTEGRATION.md).
 *
 *   POST {WEEDS_URL}/describe?include=analysis   multipart form, field "image" = the cleaned JPEG
 *
 * We use four parts of the answer:
 * - `analysis.plants`: one entry per plant (number, species, stage, box); several per species.
 * - `plant_check`: per plant number, whether it passed the service's plant check (it hides hits on
 *   non-plant pixels). Only plants that passed are shown, as on the service's own overlay.
 * - `analysis.species_summary`: the impact text per species (for its most advanced stage).
 * - `overlay_png_base64`: the photo with each plant's mask and number, stored with the saved check.
 * Its ready-made `text` is English only, so the app builds its own English/Arabic result instead.
 */
const Impact = z.object({
  text: z.string().min(1).max(600),
  source_publisher: z.string().max(200),
  impact_status: z.string(),
});
const Plant = z.object({
  number: z.number().int().positive(),
  species: z.string(),
  stage: z.string().nullable(),
  box_xyxy: z.array(z.number()).length(4).nullable(),
});
const Analysis = z.object({
  schema_version: z.literal("2"),
  model_version: z.string().max(100),
  image: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }),
  // at most 10 per species, 20 species
  plants: z.array(Plant).max(200),
  species_summary: z.array(z.object({ species: z.string(), impact: Impact.nullable() })).max(50),
});
const DescribeReply = z.object({
  overlay_png_base64: z.string().nullable().optional(),
  warnings: z.array(z.string().max(1000)).max(20),
  analysis: Analysis,
  // passed is null when a plant could not be checked (no mask); the service shows those.
  plant_check: z.array(z.object({ number: z.number().int(), passed: z.boolean().nullable() })).max(200),
});

/** What the service's warnings say, as codes the app shows in the farmer's language. */
// no_weeds_never came from service 1.x; kept for checks saved before 2.0.
export type WeedNote = "no_weeds_never" | "misses_plants" | "impact_unreviewed";
const KNOWN_NOTES: [RegExp, WeedNote][] = [
  [/finds fewer than half of the weed plants/i, "misses_plants"],
  [/impact (sentences|texts) are sourced and reviewed/i, "impact_unreviewed"],
];
/**
 * Warnings that are not for the farmer: about the model's raw answer (cut off, dropped objects), the
 * server set-up, or draft impact texts (which we never show). They go to the request log instead.
 */
const LOG_ONLY: RegExp[] = [/impact texts are drafts/i, /answer was cut off/i, /answer was not a readable/i, /were dropped/i, /masks are disabled/i];

export type Weed = {
  label: WeedId | null;
  stage: WeedStage | null;
  impact: { en: string; source: string } | null;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type WeedScan = {
  weeds: Weed[];
  /** Shown under "About this result". */
  notes: WeedNote[];
  /** Warnings we have no wording for yet: shown as the service wrote them (English). */
  otherNotes: string[];
  /** Base64 PNG of the photo with the plant masks; null when mocked or missing. Kept on the server, never sent to the phone. */
  overlay: string | null;
};

/** Plants shown per photo (the service sends up to 10 per species). Keep in step with sync.ts. */
const MAX_WEEDS = 20;
/** The service's overlay is 0.3-3 MB; anything much bigger is not what we expect. */
export const MAX_OVERLAY_B64 = 4_200_000;
const clamp = (v: number, max = 1) => Math.min(max, Math.max(0, v));

export async function findWeeds(image: CleanImage, trace?: Trace): Promise<WeedScan> {
  if (env.mockWeeds()) {
    trace?.used("weeds", "mock");
    return mockScan();
  }
  const reply = await queued(() => describe(image));
  trace?.used("weeds", reply.analysis.model_version);
  return toScan(reply, trace);
}

/** Keep the plants that passed the plant check, validated against our catalog, top of the photo first. */
function toScan(reply: z.infer<typeof DescribeReply>, trace?: Trace): WeedScan {
  const { width, height } = reply.analysis.image;
  const failed = new Set(reply.plant_check.filter((c) => c.passed === false).map((c) => c.number));
  const impacts = new Map(reply.analysis.species_summary.map((s) => [s.species, s.impact]));
  const dropped: string[] = [];
  const weeds: Weed[] = [];
  for (const d of reply.analysis.plants) {
    if (failed.has(d.number)) {
      dropped.push("plant check");
      continue;
    }
    if (!isWeedId(d.species)) {
      dropped.push("unknown species");
      continue;
    }
    if (!d.box_xyxy) {
      dropped.push("no box");
      continue;
    }
    const [x1, y1, x2, y2] = d.box_xyxy;
    const x = clamp(x1 / width);
    const y = clamp(y1 / height);
    const w = clamp((x2 - x1) / width, 1 - x);
    const h = clamp((y2 - y1) / height, 1 - y);
    if (w <= 0.005 || h <= 0.005) {
      dropped.push("tiny box");
      continue;
    }
    const stage = (WEED_STAGES as readonly string[]).includes(d.stage ?? "") ? (d.stage as WeedStage) : null;
    // Only texts the service marks as reviewed; "needs_check" drafts are left out.
    const im = impacts.get(d.species);
    const impact = im && im.impact_status === "checked" ? { en: im.text, source: im.source_publisher } : null;
    weeds.push({ label: d.species, stage, impact, x, y, w, h });
  }
  // top of the photo first, the order the scan beam finds them
  weeds.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  if (weeds.length > MAX_WEEDS) weeds.length = MAX_WEEDS;

  const notes: WeedNote[] = [];
  const otherNotes: string[] = [];
  const logged: string[] = [];
  for (const text of reply.warnings) {
    const code = KNOWN_NOTES.find(([re]) => re.test(text))?.[1];
    if (LOG_ONLY.some((re) => re.test(text))) {
      logged.push(text.slice(0, 50));
    } else if (code) {
      if (!notes.includes(code)) notes.push(code);
    } else if (otherNotes.length < 5) {
      otherNotes.push(text.slice(0, 300));
    }
  }

  const b64 = reply.overlay_png_base64;
  const overlay = b64 && b64.length <= MAX_OVERLAY_B64 && b64.startsWith("iVBORw0KGgo") ? b64 : null;
  trace?.note(`weeds ${weeds.length} shown of ${reply.analysis.plants.length}${dropped.length ? ` (hid: ${tally(dropped)})` : ""}`);
  if (logged.length) trace?.note(`weed service said: ${logged.join(" | ")}`);
  return { weeds, notes, otherNotes, overlay };
}

async function describe(image: CleanImage) {
  const form = new FormData();
  form.append("image", new Blob([image.bytes as BlobPart], { type: "image/jpeg" }), "photo.jpg");
  const key = env.weedsKey();
  const timeout = env.weedsTimeoutMs();
  const init: RequestInit & { connectTimeout: number } = {
    method: "POST",
    headers: key ? { Authorization: `Bearer ${key}` } : undefined,
    body: form,
    signal: AbortSignal.timeout(timeout),
    // The Expo dev server replaces fetch with fetch-nodeshim, which drops a socket after 30 s without
    // data unless told otherwise; a CPU photo often takes longer. Standard fetch ignores this option.
    connectTimeout: timeout,
  };
  let res: Response;
  try {
    res = await fetch(`${env.weedsUrl()}/describe?include=analysis`, init);
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || (e as { code?: string }).code === "ETIMEDOUT");
    // The network error's code (ECONNREFUSED…) says which side to look at.
    const code = e instanceof Error ? ((e as { code?: string }).code ?? (e.cause as { code?: string } | undefined)?.code) : undefined;
    throw new ModelError(timedOut ? "Weed service timed out" : `Weed service unreachable${code ? ` (${code})` : ""}`, "weeds");
  }
  if (!res.ok) throw new ModelError(`Weed service returned ${res.status}`, "weeds");
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ModelError("Weed service reply was not JSON", "weeds");
  }
  const parsed = DescribeReply.safeParse(body);
  if (!parsed.success) throw new ModelError("Weed service reply didn't match answer format 2 (service 2.x)", "weeds");
  return parsed.data;
}

/** ["plant check", "plant check", "tiny box"] -> "2 plant check, 1 tiny box" */
function tally(xs: string[]) {
  const n = new Map<string, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].map(([x, k]) => `${k} ${x}`).join(", ");
}

/**
 * The weed service runs one photo at a time, so we send it one at a time too and keep the rest
 * waiting here. Past WEEDS_QUEUE_MAX photos we answer "busy" instead of piling up more.
 * This queue lives in one server process: on EAS Hosting each isolate has its own, so the service
 * may still see a few photos at once there (it queues them itself).
 */
let tail: Promise<unknown> = Promise.resolve();
let inLine = 0;

function queued<T>(job: () => Promise<T>): Promise<T> {
  if (inLine >= env.weedsQueueMax()) throw new HttpError(503, "The weed check is busy. Try again in a minute.", "busy");
  inLine++;
  const run = tail.then(job).finally(() => {
    inLine--;
  });
  tail = run.catch(() => {});
  return run;
}

/** Mock: the design's three weeds, boxes at the same places as on the sample field photo. */
async function mockScan(): Promise<WeedScan> {
  await new Promise((r) => setTimeout(r, 600));
  const box = (x: number, y: number) => ({ label: null, stage: null, impact: null, x, y, w: 0.2, h: 0.24 });
  return { weeds: [box(0.13, 0.16), box(0.56, 0.35), box(0.28, 0.6)], notes: [], otherNotes: [], overlay: null };
}
