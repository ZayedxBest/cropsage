import type { ReactNode } from "react";
import { StyleSheet, Text, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center, start } from "@/theme/rtl";

export type VerdictTone = "amber" | "frond" | "soil" | "wait";

// @keyframes rise
const rise = {
  from: { opacity: 0.4, transform: [{ translateY: "60%" as const }] },
  to: { opacity: 1, transform: [{ translateY: "0%" as const }] },
};

type Props = {
  tone: VerdictTone;
  /** Grow to fill the rest of the screen (`.fill`). */
  fill?: boolean;
  /** Slide up from below when it first appears (`.in`). */
  rise?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** `.verdict`: the coloured status block that overlaps the bottom of the photo. */
export function Verdict({ tone, fill, rise: animate, children, style }: Props) {
  const { c, highContrast, reduceMotion } = useTheme();
  const skin: ViewStyle =
    tone === "amber"
      ? { backgroundColor: c.amber, experimental_backgroundImage: `linear-gradient(180deg, ${c.amberHi} 0%, ${c.amber} 45%, #E69C2E 100%)` }
      : tone === "frond"
        ? { backgroundColor: c.frond, experimental_backgroundImage: `linear-gradient(180deg, ${c.frondHi} 0%, ${c.frond} 50%, #296C3C 100%)` }
        : tone === "soil"
          ? { backgroundColor: c.soil, experimental_backgroundImage: `linear-gradient(180deg, #3D2D21 0%, ${c.soil} 60%, ${c.soilDeep} 100%)` }
          : { backgroundColor: c.film };
  return (
    <Animated.View
      style={[
        styles.verdict,
        skin,
        fill && styles.fill,
        !highContrast && styles.shine,
        animate && !reduceMotion && { animationName: rise, animationDuration: "520ms", animationTimingFunction: css.drawer },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Text colour on each tone. */
export function useToneInk(tone: VerdictTone) {
  const { c } = useTheme();
  return tone === "amber" ? c.kInk : tone === "wait" ? c.ink : c.kWhite;
}

/** `.lead`: "Looks like" / "Experts say". */
export function Lead({ children, color }: { children: ReactNode; color: string }) {
  const { rtl, z } = useTheme();
  return <Text style={[styles.lead, start(rtl), { color, fontSize: 18 * z }]}>{children}</Text>;
}

/** `.name`: the big answer, `clamp(46px,14vw,58px)` unless a size is given. */
export function BigName({ children, color, min = 46, vw = 14, max = 58, style }: { children: ReactNode; color: string; min?: number; vw?: number; max?: number; style?: TextStyle }) {
  const { rtl, z } = useTheme();
  const { width } = useWindowDimensions();
  const size = Math.min(max, Math.max(min, (vw / 100) * width)) * z;
  return (
    <Text
      accessibilityRole="header"
      style={[styles.name, start(rtl), { color, fontSize: size, lineHeight: size * 0.95, letterSpacing: em(-0.035, size) }, style]}
    >
      {children}
    </Text>
  );
}

/** `.meta` */
export function Meta({ children, color, style }: { children: ReactNode; color: string; style?: TextStyle }) {
  const { rtl, z } = useTheme();
  return <Text style={[styles.meta, start(rtl), { color, fontSize: 19 * z }, style]}>{children}</Text>;
}

/** `.fine`: small centred note under the actions. */
export function Fine({ children, color }: { children: ReactNode; color: string }) {
  const { rtl, z } = useTheme();
  return <Text style={[styles.fine, center(rtl), { color, fontSize: 15 * z }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  verdict: {
    position: "relative",
    zIndex: 2,
    marginTop: -30,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 26,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  fill: { flexGrow: 1 },
  shine: { boxShadow: "inset 0 1px 0 rgba(255,255,255,0.22)" },
  lead: { fontFamily: body[500], opacity: 0.9 },
  name: { fontFamily: display[800], marginTop: 6, marginBottom: 10 },
  meta: { fontFamily: body[500] },
  fine: { fontFamily: body[400], marginTop: 10, opacity: 0.9 },
});
