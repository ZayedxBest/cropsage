import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";

import { useTheme } from "@/theme";
import { css } from "@/theme/motion";

const COLORS = ["#2F7A44", "#EFA83C", "#3A8A4C", "#F5B856", "#EE8E7E", "#C5E39A", "#30231A"];

/** `.confetti`: 44 paper bits that tumble down the screen once. Off with Reduce motion. */
export function Confetti() {
  const { reduceMotion } = useTheme();
  const { height } = useWindowDimensions();
  const [bits] = useState(() =>
    Array.from({ length: 44 }, (_, i) => ({
      x: Math.random() * 100,
      d: Math.round(Math.random() * 500),
      r: Math.round(Math.random() * 720 - 360),
      c: COLORS[i % COLORS.length],
      s: 1.6 + Math.random() * 1.4,
      w: 6 + Math.round(Math.random() * 6),
    })),
  );
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.layer]}>
      {bits.map((b, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bit,
            { left: `${b.x}%`, width: b.w, height: b.w * 1.6, backgroundColor: b.c },
            {
              animationName: {
                "0%": { transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: "0deg" }] },
                "50%": { transform: [{ translateX: 18 }, { translateY: 0.55 * height }, { rotate: `${b.r / 2}deg` }] },
                "100%": { transform: [{ translateX: -10 }, { translateY: 1.12 * height }, { rotate: `${b.r}deg` }] },
              },
              animationDuration: b.s * 1000,
              animationDelay: b.d,
              animationTimingFunction: css.fall,
              animationFillMode: "forwards",
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { zIndex: 3, overflow: "hidden" },
  bit: { position: "absolute", top: -24, borderRadius: 2 },
});
