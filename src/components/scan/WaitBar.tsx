import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useTheme } from "@/theme";

/**
 * `.sb-bar`, but honest: the design fills it in a fixed 1.9 s, while a real check takes longer.
 * Here it fills fast at first, then slows down and stays well short of the end until the answer is
 * in; then it runs to the end. How fast it slows depends on how long recent checks took.
 */

type Kind = "leaf" | "field";

/** Recent check times in ms (weeds on our GPU service ~12 s; the first answer ~6 s), updated as checks finish. */
const expected: Record<Kind, number> = { leaf: 6000, field: 12000 };

export function recordWait(kind: Kind, ms: number) {
  expected[kind] = Math.round(0.5 * expected[kind] + 0.5 * Math.min(Math.max(ms, 1500), 120_000));
}

/**
 * Fraction shown after `t` ms: half at the expected time, about 64% at twice that, 75% at four times,
 * 83% at ten times. It keeps creeping on a long wait (a queued or cold photo) but never gets near the
 * end: only the answer fills the last part.
 */
const CAP = 0.9;
const shown = (t: number, exp: number) => CAP * (t / (t + exp * 0.8));

type Props = {
  kind: Kind;
  /** Changes on every new scan: the bar starts again from empty. */
  runKey: number;
  /** The answer is in: run to the end. */
  done: boolean;
  /** Stop where it is (the check failed). */
  stopped?: boolean;
  track: string;
};

export function WaitBar({ kind, runKey, done, stopped = false, track }: Props) {
  const { c, rtl, reduceMotion } = useTheme();
  const p = useSharedValue(0);
  const started = useRef(0);

  useEffect(() => {
    started.current = Date.now();
    p.set(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  useEffect(() => {
    if (done || stopped) return;
    const exp = expected[kind];
    const tick = () => {
      const target = shown(Date.now() - started.current, exp);
      p.set(reduceMotion ? target : withTiming(target, { duration: 240, easing: Easing.linear }));
    };
    tick();
    const id = setInterval(tick, 240);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, done, stopped, kind, reduceMotion]);

  useEffect(() => {
    if (!done) return;
    recordWait(kind, Date.now() - started.current);
    p.set(reduceMotion ? 1 : withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, kind, reduceMotion]);

  const fill = useAnimatedStyle(() => ({ width: `${p.get() * 100}%` }));

  return (
    <View style={[styles.bar, { backgroundColor: track }]}>
      <Animated.View
        style={[
          styles.fill,
          { backgroundColor: c.amber, experimental_backgroundImage: `linear-gradient(90deg, ${c.amberHi}, ${c.amber})` },
          rtl ? { alignSelf: "flex-end" } : null,
          fill,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 6, borderRadius: 3, marginTop: 16, marginBottom: 6, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3 },
});
