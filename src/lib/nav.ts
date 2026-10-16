import { router, type Href } from "expo-router";

import type { Check } from "@/state/checks";
import { useSession } from "@/state/session";

/**
 * Route paths typed as Href explicitly, because a long-running dev server can leave stale
 * generated route types that leave some routes out.
 */
export const HOME = "/" as Href;
export const route = (path: string) => path as Href;

/** The design's `go("home")`: drop every pushed screen and show Home. */
export function goHome() {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(HOME);
}

/** `startLeaf` / `startWeed`: open the camera in a scan mode. */
export function startScan(mode: "leaf" | "weed") {
  useSession.setState({ mode, photo: null });
  router.push(route("/capture"));
}

/** `[data-open]`: open a saved check from Home or My checks. It comes back to where it was opened. */
export function openCheck(check: Check, from: "home" | "history") {
  useSession.setState({ photo: null, mode: check.kind === "field" ? "weed" : "leaf" });
  router.push({ pathname: route(check.kind === "field" ? "/weeds" : "/second") as never, params: { from, checkId: check.id } });
}
