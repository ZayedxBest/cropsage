import type { TextStyle, ViewStyle } from "react-native";

// Per-screen layout flipping (no I18nManager). See docs/ENGINEERING.md.

/** A horizontal row that starts on the reading side. */
export const row = (rtl: boolean): ViewStyle => ({ flexDirection: rtl ? "row-reverse" : "row" });

/** Text aligned to the reading side (`text-align:start`). */
export const start = (rtl: boolean): TextStyle => ({
  textAlign: rtl ? "right" : "left",
  writingDirection: rtl ? "rtl" : "ltr",
});

/** Centered text that still shapes punctuation in the right direction. */
export const center = (rtl: boolean): TextStyle => ({
  textAlign: "center",
  writingDirection: rtl ? "rtl" : "ltr",
});
