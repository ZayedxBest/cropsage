import { runTask } from "expo-server";

import { cleanOverlay } from "./image";
import { getStore } from "./store";

/**
 * The weed service's overlay (the photo with each plant's mask) is never uploaded by the phone.
 * /api/weeds keeps it on the server for 30 minutes, tied to the device, and sends its id plus a
 * 10-minute link to show it. Save claims it by that id and stores it next to the check's photo.
 * Overlays that are not saved are removed.
 */
export const OVERLAY_KEEP_MS = 30 * 60_000;

/** Keep an overlay from the weed service until Save. Never fails the scan: no overlay just means none is stored. */
export async function keepOverlay(deviceId: string, base64: string): Promise<string | null> {
  const store = getStore();
  try {
    const id = crypto.randomUUID();
    await store.putPendingOverlay(id, deviceId, cleanOverlay(base64));
    return id;
  } catch (e) {
    console.error("overlay keep failed", e);
    return null;
  } finally {
    pruneExpired();
  }
}

/** A 10-minute link so the phone can show the overlay it just got. Null if it can't be made (the scan still works). */
export async function overlayLink(deviceId: string, overlayId: string): Promise<string | null> {
  try {
    return await getStore().signPendingOverlay(overlayId, deviceId, 600);
  } catch (e) {
    console.error("overlay link failed", e);
    return null;
  }
}

/** Save: move this device's pending overlay next to the check's photo. Null if it expired or isn't theirs. */
export async function claimOverlay(deviceId: string, overlayId: string, checkId: string): Promise<string | null> {
  const store = getStore();
  const path = `${deviceId}/${checkId}.overlay.png`;
  try {
    return (await store.claimPendingOverlay(overlayId, deviceId, new Date(Date.now() - OVERLAY_KEEP_MS), path)) ? path : null;
  } catch (e) {
    // The check is still saved, just without its overlay.
    console.error("overlay claim failed", e);
    return null;
  } finally {
    pruneExpired();
  }
}

/** Remove unsaved overlays older than 30 minutes, after the response has gone out. */
function pruneExpired() {
  runTask(() =>
    getStore()
      .prunePendingOverlays({ before: new Date(Date.now() - OVERLAY_KEEP_MS) })
      .catch((e) => console.error("overlay prune failed", e)),
  );
}
