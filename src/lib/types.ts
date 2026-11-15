// Shapes of the API's answers, as the app sees them. Kept in step with src/server by hand:
// the app must never import server code.

import type { DiseaseId, OtherPlantId, WeedId, WeedStage } from "@/i18n/catalog";

export type Sureness = "not_sure" | "fairly_sure" | "sure";
export type ExpertId = "sprout" | "hat" | "leaf";

export type FirstAnswer =
  | { recognized: false }
  | { recognized: true; diseaseId: DiseaseId; healthy: boolean; confidence: number; sureness: Sureness };

/** offList: this expert saw a plant that is not on our list (missing on older checks). */
export type Opinion = { expert: ExpertId; round: 1 | 2; diseaseId: DiseaseId; message: string; sureness: Sureness; changed: boolean; offList?: boolean };

export type Verdict = {
  diseaseId: DiseaseId;
  sureness: Sureness;
  score: number;
  decision: string;
  steps: [string, string, string] | string[];
  agree: number;
  voters: number;
  replacesFirst: boolean;
  /** The experts saw a plant that is not on our list: show "Not on our list", not the disease. Missing on older checks. */
  offList?: boolean;
  /** The judge's guess at which plant it is, only when offList. */
  plant?: OtherPlantId;
};

export type DebateEvent =
  | { type: "opinion"; expert: ExpertId; opinion: Omit<Opinion, "expert"> }
  | { type: "expert_failed"; expert: ExpertId; round: 1 | 2 }
  | { type: "verdict"; verdict: Verdict }
  | { type: "error"; code: "experts" | "judge" };

/**
 * One weed the weed service found (the largest plant of its species), its box in 0..1 of the photo.
 * label null: the design's placeholder ("[Weed name]"), from the mock or checks saved before the service.
 * stage and impact are missing on those older checks.
 */
export type Weed = {
  label: WeedId | null;
  stage?: WeedStage | null;
  /** The service's English impact sentence and its publisher; Arabic comes from src/i18n/weedImpact.ts. */
  impact?: { en: string; source: string } | null;
  x: number;
  y: number;
  w: number;
  h: number;
};
/** What the weed service's warnings say, shown under "About this result". */
export type WeedNote = "no_weeds_never" | "misses_plants" | "impact_unreviewed";
/** POST /api/weeds. overlayId: the plant-mask overlay kept on the server for 30 minutes; Save stores it. */
/** `overlayUrl`: a 10-minute link to the weed service's picture of the plant masks (shown under the boxes). */
export type WeedScan = { weeds: Weed[]; notes: WeedNote[]; otherNotes: string[]; overlayId: string | null; overlayUrl?: string | null };

/** What a saved check holds (also what the server stores). */
export type LeafResult = { kind: "leaf"; first: FirstAnswer; opinions: Opinion[]; verdict: Verdict };
export type FieldResult = { kind: "field"; weeds: Weed[]; notes?: WeedNote[]; otherNotes?: string[] };
export type CheckResult = LeafResult | FieldResult;

// ---- CropSager rover (what /api/rover/* returns) ----

export type CapturePhotoStatus = "missing" | "uploaded" | "analysing" | "done" | "failed";
/** The weed scan stored with a capture (the overlay is a separate link). */
export type CaptureWeedResult = Omit<WeedScan, "overlayId" | "overlayUrl">;
export type CaptureSummary = {
  id: string;
  ts: number;
  source: "app" | "rover";
  weed: { status: CapturePhotoStatus; error: string | null; result: CaptureWeedResult | null };
  leaf: { status: CapturePhotoStatus; error: string | null; result: FirstAnswer | null };
};
export type CaptureDetail = CaptureSummary & {
  weed: CaptureSummary["weed"] & { photoUrl: string | null; overlayUrl: string | null };
  leaf: CaptureSummary["leaf"] & { photoUrl: string | null };
};
export type CaptureRequest = { id: string; createdAt: number; status: "pending" | "taken" | "done" | "failed"; captureId: string | null };
/** configured false: this camera is not set up on the rover yet (missing in older heartbeats: true). */
export type RoverCamera = { configured?: boolean; ok: boolean; serial?: number | null; model?: string | null; error?: string | null };
export type RoverOverview =
  | { linked: false }
  | {
      linked: true;
      rover: { id: string; online: boolean; lastSeen: number | null; cameras: { weed: RoverCamera; leaf: RoverCamera } | null };
      requests: CaptureRequest[];
      captures: CaptureSummary[];
    };
