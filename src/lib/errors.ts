import type { StringKey } from "@/i18n/en";
import type { ApiErrorKind } from "./api";

/** The message a screen shows for a failed request. */
export function errorText(kind: ApiErrorKind, t: (k: StringKey) => string) {
  // There is no wording yet for "daily limit reached" or "too many codes"; they use the general message.
  return kind === "offline" ? t("errOffline") : kind === "bad_code" ? t("restoreBad") : t("errServer");
}
