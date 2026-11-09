import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";

import { Expert, SQUAD } from "@/components/Expert";
import { buzz } from "@/lib/haptics";
import { useTheme } from "@/theme";
import { css } from "@/theme/motion";

/**
 * While a photo is being checked: the three experts run around a flat oval (the splash's `.runner`
 * and `runBob`), taking turns to hop (the debate's `hop` / `shadowHop`). Tap one and it hops too.
 * With Reduce motion they just stand in a row.
 */

const SIZE = 64;
const STRIP = 118;
/** One lap of the oval. */
const LAP = 4200;
/** A hop every HOP_EVERY ms, in turn. */
const HOP_EVERY = 1300;

// @keyframes runBob (splash) / hop / shadowHop (debate)
const runBob = {
  from: { transform: [{ translateY: 0 }, { rotate: "-3deg" }] },
  to: { transform: [{ translateY: -8 }, { rotate: "4deg" }] },
};
const hop = {
  "0%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "25%": { transform: [{ translateY: 2 }, { scaleX: 1.06 }, { scaleY: 0.9 }] },
  "55%": { transform: [{ translateY: -20 }, { scaleX: 0.96 }, { scaleY: 1.06 }] },
  "80%": { transform: [{ translateY: 0 }, { scaleX: 1.04 }, { scaleY: 0.95 }] },
  "100%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
};
const shadowHop = {
  "0%": { transform: [{ scale: 1 }], opacity: 1 },
  "55%": { transform: [{ scale: 0.6 }], opacity: 0.5 },
  "100%": { transform: [{ scale: 1 }], opacity: 1 },
};

/** `dark`: on the weeds screen's soil-brown panel, where the shadow needs to be darker to show. */
export function RunningSquad({ dark = false }: { dark?: boolean }) {
  const { reduceMotion } = useTheme();
  const [width, setWidth] = useState(0);
  const [hops, setHops] = useState([0, 0, 0]);
  const lap = useSharedValue(0);

  const jump = (i: number) => setHops((h) => h.map((n, j) => (j === i ? n + 1 : n)));

  useEffect(() => {
    if (reduceMotion) return;
    lap.value = withRepeat(withTiming(1, { duration: LAP, easing: Easing.linear }), -1, false);
    let turn = 0;
    const id = setInterval(() => jump(turn++ % 3), HOP_EVERY);
    return () => {
      clearInterval(id);
      cancelAnimation(lap);
    };
  }, [reduceMotion, lap]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const shadow = dark ? "rgba(0,0,0,0.32)" : "rgba(0,0,0,0.14)";

  return (
    <View style={styles.strip} onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {reduceMotion ? (
        <View style={styles.still}>
          {SQUAD.map((s) => (
            <View key={s.kind}>
              <Expert kind={s.kind} size={SIZE} bobbing={false} />
              <View style={[styles.shadow, { backgroundColor: shadow }]} />
            </View>
          ))}
        </View>
      ) : (
        width > 0 &&
        SQUAD.map((s, i) => (
          <Runner
            key={s.kind}
            i={i}
            kind={s.kind}
            lap={lap}
            rx={Math.min(width / 2 - SIZE / 2 - 6, 130)}
            hop={hops[i]}
            shadow={shadow}
            onPress={() => {
              buzz(8);
              jump(i);
            }}
          />
        ))
      )}
    </View>
  );
}

type RunnerProps = {
  i: number;
  kind: (typeof SQUAD)[number]["kind"];
  lap: SharedValue<number>;
  rx: number;
  hop: number;
  shadow: string;
  onPress: () => void;
};

/** One expert on the oval: nearer ones (lower on screen) are bigger and drawn on top, as on the splash. */
function Runner({ i, kind, lap, rx, hop: hops, shadow, onPress }: RunnerProps) {
  const style = useAnimatedStyle(() => {
    const a = lap.value * 2 * Math.PI + (i * 2 * Math.PI) / 3;
    const y = 12 * Math.sin(a);
    const depth = 0.88 + 0.12 * Math.sin(a);
    // Running clockwise: moving left on the near side, so face left there.
    const face = Math.sin(a) > 0 ? -1 : 1;
    return {
      zIndex: Math.round(100 + y),
      transform: [{ translateX: rx * Math.cos(a) }, { translateY: y }, { scale: depth }, { scaleX: face }],
    };
  });
  return (
    <Animated.View style={[styles.runner, style]}>
      <Pressable onPress={onPress} accessible={false} hitSlop={6}>
        <Animated.View
          key={`h${hops}`}
          style={[styles.hopper, hops > 0 && { animationName: hop, animationDuration: "480ms", animationTimingFunction: css.pop }]}
        >
          <Animated.View
            style={{
              animationName: runBob,
              animationDuration: "250ms",
              animationDirection: "alternate",
              animationIterationCount: "infinite",
              animationTimingFunction: "ease-in-out",
              animationDelay: -80 * i,
            }}
          >
            <Expert kind={kind} size={SIZE} bobbing={false} />
          </Animated.View>
        </Animated.View>
        <Animated.View
          key={`s${hops}`}
          style={[
            styles.shadow,
            { backgroundColor: shadow },
            hops > 0 && { animationName: shadowHop, animationDuration: "480ms", animationTimingFunction: css.pop },
          ]}
        />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  strip: { height: STRIP, marginTop: 18, alignItems: "center", justifyContent: "center" },
  still: { flexDirection: "row", gap: 14 },
  runner: { position: "absolute", left: "50%", top: (STRIP - SIZE) / 2 - 6, marginLeft: -SIZE / 2, width: SIZE, height: SIZE + 8 },
  hopper: { transformOrigin: "50% 100%" },
  shadow: { alignSelf: "center", width: SIZE * 0.6, height: 7, borderRadius: 4, marginTop: -4 },
});
