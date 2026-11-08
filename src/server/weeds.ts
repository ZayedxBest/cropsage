import { z } from "zod/v4";

import { isWeedId, WEED_STAGES, type WeedId, type WeedStage } from "@/i18n/catalog";
import { env } from "./env";
import { HttpError } from "./http";
import type { CleanImage } from "./image";
import { ModelError } from "./llm";
import type { Trace } from "./trace";

/**
 * Our weed service (weed-vlm-service, contract v1; see its docs/INTEGRATION.md).
 *
 *   POST {WEEDS_URL}/describe?include=analysis   multipart form, field "image" = the cleaned JPEG
 *
 * We use three parts of the answer:
 * - `legend`: the species left after the service's plant check (it hides hits on non-plant pixels).
 *   Only these are shown.
 * - `analysis.detections`: species, stage, box and impact sentence for each of them.
 * - `overlay_png_base64`: the photo with each plant's mask, stored with the saved check.
 * Its ready-made `text` is English only, so the app builds its own English/Arabic result instead.
 */
const Impact = z.object({
  sentence: z.string().min(1).max(600),
  source_publisher: z.string().max(200),
  impact_status: z.string(),
});
const Detection = z.object({
  species: z.string(),
  stage: z.string().nullable(),
  box_xyxy: z.array(z.number()).length(4).nullable(),
  impact: Impact.nullable(),
});
const Analysis = z.object({
  schema_version: z.literal("1"),
  model_version: z.string().max(100),
  image: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }),
  detections: z.array(Detection).max(50),
});
const DescribeReply = z.object({
  legend: z.array(z.object({ species: z.string() })).max(50),
  overlay_png_base64: z.string().nullable().optional(),
  warnings: z.array(z.string().max(1000)).max(20),
  analysis: Analysis,
});

/** What the service's warnings say, as codes the app shows in the farmer's language. */
export type WeedNote = "no_weeds_never" | "impact_unreviewed";
const KNOWN_NOTES: [RegExp, WeedNote][] = [
  [/never answers 'no weeds'/i, "no_weeds_never"],
  [/impact sentences are sourced and reviewed/i, "impact_unreviewed"],
];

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

const MAX_WEEDS = 12;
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

/** Keep the species that passed the plant check, validated against our catalog, top of the photo first. */
function toScan(reply: z.infer<typeof DescribeReply>, trace?: Trace): WeedScan {
  const { width, height } = reply.analysis.image;
  const passed = new Set(reply.legend.map((l) => l.species));
  const dropped: string[] = [];
  const weeds: Weed[] = [];
  for (const d of reply.analysis.detections) {
    if (!passed.has(d.species)) {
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
    // Only sentences the service marks as reviewed; "needs_check" ones are left out.
    const impact = d.impact && d.impact.impact_status === "checked" ? { en: d.impact.sentence, source: d.impact.source_publisher } : null;
    weeds.push({ label: d.species, stage, impact, x, y, w, h });
  }
  // top of the photo first, the order the scan beam finds them
  weeds.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  if (weeds.length > MAX_WEEDS) weeds.length = MAX_WEEDS;

  const notes: WeedNote[] = [];
  const otherNotes: string[] = [];
  for (const text of reply.warnings) {
    const code = KNOWN_NOTES.find(([re]) => re.test(text))?.[1];
    if (code) {
      if (!notes.includes(code)) notes.push(code);
    } else if (otherNotes.length < 5) {
      otherNotes.push(text.slice(0, 300));
    }
  }

  const b64 = reply.overlay_png_base64;
  const overlay = b64 && b64.length <= MAX_OVERLAY_B64 && b64.startsWith("iVBORw0KGgo") ? b64 : null;
  trace?.note(`weeds ${weeds.length} shown of ${reply.analysis.detections.length}${dropped.length ? ` (hid: ${dropped.join(", ")})` : ""}`);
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
  if (!parsed.success) throw new ModelError("Weed service reply didn't match contract v1", "weeds");
  return parsed.data;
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
