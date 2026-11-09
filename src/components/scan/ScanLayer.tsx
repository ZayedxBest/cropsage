import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { useTheme } from "@/theme";

type Props = {
  /** Photo height in points: the sweep travels exactly this far. */
  height: number;
  duration?: number;
  delay?: number;
  /** Still waiting for the answer: after its pass, the beam keeps sweeping up and down until this is false. */
  waiting?: boolean;
};

const flash = { from: { opacity: 0.9 }, to: { opacity: 0 } };

/**
 * `scanLayer()`: a shutter flash, then a dark veil with an amber beam sweeping top to bottom
 * (1900ms after 180ms, linear). The veil covers what hasn't been scanned yet.
 */
export function ScanLayer({ height, duration = 1900, delay = 180, waiting = false }: Props) {
  const { reduceMotion } = useTheme();
  const sweep = { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: height }] } };
  // The design's pass ends at the bottom; from there a lone beam (no veil) keeps going while we wait.
  const back = { from: { transform: [{ translateY: height }] }, to: { transform: [{ translateY: 0 }] } };
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setPassed(true), delay + duration);
    return () => clearTimeout(id);
  }, [delay, duration]);
  return (
    <>
      {waiting && passed && !reduceMotion && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.idle,
            {
              animationName: back,
              animationDuration: "1500ms",
              animationDirection: "alternate",
              animationIterationCount: "infinite",
              animationTimingFunction: "ease-in-out",
            },
          ]}
        >
          <View style={[styles.beam, styles.soft]} />
        </Animated.View>
      )}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.scanner,
          {
            animationName: sweep,
            animationDuration: reduceMotion ? 1 : duration,
            animationDelay: reduceMotion ? 0 : delay,
            animationTimingFunction: "linear",
            animationFillMode: "both",
          },
        ]}
      >
        <View style={[StyleSheet.absoluteFill, styles.veil]} />
        <View style={styles.beam}>
          <View style={styles.trail} />
        </View>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.flash,
          { animationName: flash, animationDuration: reduceMotion ? 1 : 280, animationTimingFunction: "ease-out", animationFillMode: "forwards" },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  scanner: { zIndex: 2 },
  idle: { position: "absolute", left: 0, right: 0, top: 0, height: 0, zIndex: 3 },
  soft: { opacity: 0.85 },
  veil: { backgroundColor: "rgba(18,12,6,0.45)" },
  beam: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -2,
    height: 4,
    zIndex: 1,
    backgroundColor: "#EFA83C",
    boxShadow: "0 0 16px 3px rgba(233,162,59,0.7)",
  },
  trail: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: "100%",
    height: 70,
    experimental_backgroundImage: "linear-gradient(to top, rgba(233,162,59,0.3), rgba(233,162,59,0))",
  },
  flash: { backgroundColor: "#fff", zIndex: 4 },
});
