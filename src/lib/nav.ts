import { router, type Href } from "expo-router";

/**
 * Home ("/"). Typed as Href explicitly because a long-running dev server can leave stale
 * generated route types that leave "/" out.
 */
export const HOME = "/" as Href;

/** The design's `go("home")`: drop every pushed screen and show Home. */
export function goHome() {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(HOME);
}
