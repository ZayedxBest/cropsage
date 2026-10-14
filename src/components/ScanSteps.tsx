import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";
import { CheckIcon } from "./icons";

export type StepState = "idle" | "now" | "done";
export type Step = { label: string; state: StepState; /** right-hand count (`em`) */ note?: string; noteKey?: number };

const popIn = { from: { opacity: 0, transform: [{ scale: 0.55 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const spin = { from: { transform: [{ rotate: "0deg" }] }, to: { transform: [{ rotate: "360deg" }] } };

/** `.dotspin`: a ring with a green arc, turning every 800ms. */
export function DotSpin({ size = 16, track }: { size?: number; track?: string }) {
  const { c, reduceMotion } = useTheme();
  return (
    <Animated.View
      style={[
        { width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: track ?? c.line, borderTopColor: c.frond },
        !reduceMotion && { animationName: spin, animationDuration: "800ms", animationTimingFunction: "linear", animationIterationCount: "infinite" },
      ]}
    />
  );
}

/** `.sb-steps`: a short checklist whose current step spins and finished steps pop a green tick. */
export function ScanSteps({ steps }: { steps: Step[] }) {
  const { c, rtl, z, reduceMotion } = useTheme();
  return (
    <View style={styles.list}>
      {steps.map((s) => {
        const color = s.state === "idle" ? c.muted : c.ink;
        return (
          <View key={s.label} style={[styles.li, row(rtl), { minHeight: 54 * z }]}>
            <Animated.View
              key={s.state}
              style={[
                styles.dot,
                s.state === "now" ? { borderColor: "transparent" } : { borderColor: c.line },
                s.state === "done" && { backgroundColor: c.frond, borderColor: c.frond },
                s.state === "done" && !reduceMotion && { animationName: popIn, animationDuration: "380ms", animationTimingFunction: css.pop },
              ]}
            >
              {s.state === "now" && <DotSpin size={26} />}
              {s.state === "done" && <CheckIcon size={16} color="#fff" />}
            </Animated.View>
            <Animated.Text
              style={[
                styles.lab,
                start(rtl),
                { fontSize: 18 * z, color, fontFamily: s.state === "now" ? body[600] : body[400] },
                { transitionProperty: "color", transitionDuration: reduceMotion ? 0 : 220, transitionTimingFunction: "ease-out" },
              ]}
            >
              {s.label}
            </Animated.Text>
            {s.note ? (
              <Animated.View
                key={s.noteKey}
                style={!reduceMotion && s.noteKey ? { animationName: popIn, animationDuration: "300ms", animationTimingFunction: css.pop } : undefined}
              >
                <Text style={[styles.em, { color: c.amberText, fontSize: 15 * z }]}>{s.note}</Text>
              </Animated.View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: 12, gap: 4 },
  li: { alignItems: "center", gap: 14 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 3, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  lab: { flex: 1 },
  em: { fontFamily: body[600], fontVariant: ["tabular-nums"] },
});
