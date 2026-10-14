import { useMemo } from "react";
import { useColorScheme } from "react-native";

import { STRINGS, isRTL, type StringKey } from "@/i18n";
import { useSettings } from "@/state/settings";
import { fixed, getPalette, type Colors } from "./colors";

export { body, display, em } from "./fonts";
export type { Colors } from "./colors";

/** Text size setting -> zoom, like `body.style.zoom` in the design. */
const ZOOM = { 1: 1, 2: 1.15, 3: 1.3 } as const;

export type Theme = {
  c: Colors;
  dark: boolean;
  highContrast: boolean;
  reduceMotion: boolean;
  /** Multiply sizes by this to follow the Text size setting. */
  z: number;
  lang: "en" | "ar";
  rtl: boolean;
  t: (key: StringKey) => string;
};

export function useTheme(): Theme {
  const scheme = useColorScheme();
  const theme = useSettings((s) => s.theme);
  const contrast = useSettings((s) => s.contrast);
  const motion = useSettings((s) => s.motion);
  const text = useSettings((s) => s.text);
  const lang = useSettings((s) => s.lang);

  return useMemo(() => {
    const dark = theme === "system" ? scheme === "dark" : theme === "dark";
    const strings = STRINGS[lang];
    return {
      c: { ...getPalette(dark, contrast), ...fixed },
      dark,
      highContrast: contrast,
      reduceMotion: motion,
      z: ZOOM[text] ?? 1,
      lang,
      rtl: isRTL(lang),
      t: (key: StringKey) => strings[key],
    };
  }, [scheme, theme, contrast, motion, text, lang]);
}
