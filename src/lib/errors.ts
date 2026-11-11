import type { StringKey } from "@/i18n/en";
import type { ApiErrorKind } from "./api";

/** The message a screen shows for a failed request. */
export function errorText(kind: ApiErrorKind, t: (k: StringKey) => string) {
  const key: Record<ApiErrorKind, StringKey> = {
    offline: "errOffline",
    bad_code: "restoreBad",
    limit: "errLimit",
    locked: "errLocked",
    server: "errServer",
    rover_offline: "errRoverOffline",
    not_linked: "errNotLinked",
  };
  return t(key[kind]);
}
