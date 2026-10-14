import { ar } from "./ar";
import { en, type StringKey, type Strings } from "./en";

export type Lang = "en" | "ar";
export type { StringKey, Strings };

export const STRINGS: Record<Lang, Strings> = { en, ar };

export const isRTL = (lang: Lang) => lang === "ar";
