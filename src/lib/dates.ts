import type { Lang } from "@/i18n";

/**
 * `dayLabel(ts)` from the design: "Today", otherwise the day and month.
 * The design also asks for a "yesterday" string that its text tables don't have,
 * so yesterday falls through to the plain date here.
 */
export function dayLabel(ts: number, lang: Lang, today: string) {
  const d = new Date(ts || Date.now());
  const n = new Date();
  const k = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  if (Math.round((k(n) - k(d)) / 864e5) === 0) return today;
  try {
    return d.toLocaleDateString(lang === "ar" ? "ar-AE" : "en-GB", { day: "numeric", month: "long" });
  } catch {
    return d.toDateString();
  }
}
