import { randomUUID } from "expo-crypto";

import { useChecks, type Check } from "@/state/checks";
import { useOnboarded } from "@/state/onboarded";
import { useProfile, type Profile } from "@/state/profile";
import { clearRemoteChecks, pullAll, pushCheck, pushProfile, recover, type RemoteCheck } from "./api";
import { deleteKeptPhotos, keepPhoto, readKeptPhoto } from "./photo";
import type { CheckResult } from "./types";

const PROFILE_KEYS = ["name", "farm", "crops", "customCrops", "farmTypes", "farmOther", "focus"] as const;
const profileData = (p: Profile) => Object.fromEntries(PROFILE_KEYS.map((k) => [k, p[k]])) as Profile;

const fromRemote = (r: RemoteCheck): Check => ({
  id: r.id,
  kind: r.result.kind,
  ts: r.ts,
  result: r.result,
  photoUri: null,
  photoUrl: r.photoUrl,
  overlayUrl: r.overlayUrl ?? null,
  synced: true,
});

let started = false;
let profileTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Called once when the app opens: registers the phone if needed, pulls the server's copy,
 * uploads anything saved while offline, and keeps the profile in step from then on.
 * Every step is best-effort; the app works offline and catches up next time.
 */
export function startSync() {
  if (started) return;
  started = true;

  useProfile.subscribe((p, prev) => {
    if (PROFILE_KEYS.every((k) => p[k] === prev[k])) return;
    clearTimeout(profileTimer);
    profileTimer = setTimeout(() => pushProfile(profileData(useProfile.getState())).catch(() => {}), 1500);
  });

  (async () => {
    try {
      const remote = await pullAll();
      useChecks.getState().merge(remote.checks.map(fromRemote));
      // A fresh install restored nothing locally yet: take the server's profile. Otherwise this phone's wins.
      const local = useProfile.getState();
      if (remote.profile && !local.name && !local.crops.length && !local.farm) {
        const { updatedAt: _u, ...data } = remote.profile;
        local.update(data as Partial<Profile>);
      } else {
        await pushProfile(profileData(local));
      }
      await uploadPending();
    } catch {}
  })();
}

/** Upload checks that were saved while offline. */
async function uploadPending() {
  for (const c of useChecks.getState().checks.filter((x) => !x.synced && x.result)) {
    const photo = c.photoUri ? await readKeptPhoto(c.photoUri) : null;
    const overlay = photo && c.overlayUri ? await readKeptPhoto(c.overlayUri) : null;
    await pushCheck({ id: c.id, ts: c.ts, result: c.result! }, photo, overlay);
    useChecks.getState().markSynced(c.id);
  }
}

/** "Save": keep it on the phone right away, then send it to the server (with a weed check's overlay). */
export async function saveCheck(result: CheckResult, photoB64: string | null, isSample: boolean, overlayB64: string | null = null) {
  const id = randomUUID();
  const ts = Date.now();
  // The sample photo isn't the farmer's: don't keep or upload it, or its overlay.
  const photoUri = photoB64 && !isSample ? await keepPhoto(photoB64, id) : null;
  const overlayUri = photoUri && overlayB64 ? await keepPhoto(overlayB64, id, true) : null;
  useChecks.getState().add({ id, kind: result.kind, ts, result, photoUri, photoUrl: null, overlayUri, overlayUrl: null, synced: false });
  pushCheck({ id, ts, result }, photoUri ? photoB64 : null, overlayUri ? overlayB64 : null)
    .then(() => useChecks.getState().markSynced(id))
    .catch(() => {});
}

/** "Clear my checks": this phone and the account. */
export async function clearAllChecks() {
  useChecks.getState().clear();
  deleteKeptPhotos();
  await clearRemoteChecks().catch(() => {});
}

/** Restore screen: sign in with the recovery code and replace this phone's checks and profile. */
export async function restoreWithCode(code: string) {
  await recover(code);
  const remote = await pullAll();
  useChecks.getState().replaceAll(remote.checks.map(fromRemote));
  if (remote.profile) {
    const { updatedAt: _u, ...data } = remote.profile;
    useProfile.getState().update(data as Partial<Profile>);
  }
  // The farmer set the app up on their old phone; restoring from Welcome skips the tutorial.
  useOnboarded.getState().setOnboarded(true);
}

