import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { Expert, SQUAD } from "@/components/Expert";
import { Sparks } from "@/components/Sparks";
import { buzz } from "@/lib/haptics";
import { HOME, route } from "@/lib/nav";
import { useOnboarded } from "@/state/onboarded";
import { useSession } from "@/state/session";
import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center } from "@/theme/rtl";

const R0 = 86;
const SPARKS: [number, number][] = [[-120, -40], [118, -52], [-96, 60], [104, 58], [0, -96], [-40, 96], [46, -88], [150, 10], [-150, 4]];
const WORD = [..."Crop", ..."Sage"];

// @keyframes runBob / poofRing / letterIn / perchIn
const runBob = {
  from: { transform: [{ translateY: 0 }, { rotate: "-3deg" }] },
  to: { transform: [{ translateY: -8 }, { rotate: "4deg" }] },
};
const letterIn = {
  from: { opacity: 0, transform: [{ translateY: 26 }, { scale: 0.3 }, { rotate: "-8deg" }] },
  to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }, { rotate: "0deg" }] },
};
const perchIn = {
  from: { opacity: 0, transform: [{ translateY: 34 }, { scale: 0.4 }] },
  to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
};

/** `splash()`: three experts run in circles, merge in a poof, and spell CropSage. Tap to skip. */
export default function Splash() {
  const { c, t, z, reduceMotion } = useTheme();
  const onboarded = useOnboarded((s) => s.onboarded);
  const [first] = useState(() => !onboarded);
  const [stage, setStage] = useState({ gone: reduceMotion, poof: 0, show: reduceMotion, perched: reduceMotion, tag: reduceMotion, out: false });
  const clock = useSharedValue(0);
  const f = first ? 1 : 0.55;
  const T1 = 1900 * f;
  const T2 = 2450 * f;

  const finish = () => {
    if (useSession.getState().splashShown) return;
    useSession.getState().setSplashShown();
    const next = useOnboarded.getState().onboarded ? HOME : route("/welcome");
    if (reduceMotion) {
      router.replace(next);
      return;
    }
    setStage((s) => ({ ...s, out: true }));
    setTimeout(() => router.replace(next), 300);
  };

  useEffect(() => {
    useSession.setState({ splashShown: false });
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    if (reduceMotion) {
      at(1100, finish);
      return () => timers.forEach(clearTimeout);
    }
    const reveal = () => {
      setStage((s) => ({ ...s, gone: true, poof: s.poof + 1 }));
      buzz([12, 30, 18]);
      at(80, () => setStage((s) => ({ ...s, show: true })));
      at(80 + 8 * 55 + 120, () => {
        setStage((s) => ({ ...s, perched: true }));
        buzz(8);
      });
      at(80 + 8 * 55 + 420, () => setStage((s) => ({ ...s, tag: true })));
      at(first ? 1700 : 1100, finish);
    };
    clock.value = withTiming(T2, { duration: T2, easing: Easing.linear }, (done) => {
      if (done) scheduleOnRN(reveal);
    });
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const m = reduceMotion ? 0 : 1;

  return (
    <Pressable style={{ flex: 1 }} onPress={finish} accessibilityRole="button" accessibilityLabel="CropSage">
      <Animated.View
        style={[
          styles.splash,
          { backgroundColor: c.film, experimental_backgroundImage: `radial-gradient(circle at 50% 42%, ${c.paper} 0%, ${c.film} 75%)` },
          {
            opacity: stage.out ? 0 : 1,
            transform: [{ scale: stage.out ? 1.04 : 1 }],
            transitionProperty: ["opacity", "transform"],
            transitionDuration: [300, 300],
            transitionTimingFunction: ["ease-out", css.ease],
          },
        ]}
      >
        <View style={styles.stage}>
          {/* .orbit */}
          <Animated.View
            style={[
              styles.anchor,
              { opacity: stage.gone ? 0 : 1, transitionProperty: "opacity", transitionDuration: 120 * m, transitionTimingFunction: "ease-out" },
            ]}
          >
            {SQUAD.map((s, i) => (
              <Runner key={s.kind} i={i} kind={s.kind} clock={clock} T1={T1} T2={T2} />
            ))}
          </Animated.View>

          {/* .poof */}
          <View style={styles.anchor} pointerEvents="none">
            {stage.poof > 0 && (
              <>
                <PoofRing color={c.frond} delay={0} />
                <PoofRing color={c.amber} delay={90} />
                <View style={styles.sparkBox}>
                  <Sparks burst={stage.poof} offsets={SPARKS} size={18} top="50%" colorAt={(i) => (i % 2 === 1 ? c.frond : c.amber)} />
                </View>
              </>
            )}
          </View>

          {/* .wordmark */}
          <View style={styles.wordmark}>
            <View style={styles.perch} pointerEvents="none">
              {SQUAD.map((s, i) =>
                stage.perched ? (
                  <Animated.View
                    key={s.kind}
                    style={[
                      styles.pc,
                      { left: `${[20, 50, 80][i]}%` },
                      !reduceMotion && { animationName: perchIn, animationDuration: "560ms", animationDelay: i * 90, animationTimingFunction: css.pop, animationFillMode: "both" },
                    ]}
                  >
                    <Expert kind={s.kind} size={60} />
                  </Animated.View>
                ) : null,
              )}
            </View>
            <View style={styles.wm} accessibilityRole="header" accessibilityLabel="CropSage">
              {stage.show &&
                WORD.map((ch, i) => (
                  <Animated.Text
                    key={i}
                    style={[
                      styles.letter,
                      { color: i < 4 ? c.ink : c.frondText, fontSize: 60 * z, lineHeight: 60 * z * 1.1, letterSpacing: em(-0.04, 60 * z) },
                      !reduceMotion && { animationName: letterIn, animationDuration: "560ms", animationDelay: i * 55, animationTimingFunction: css.pop, animationFillMode: "both" },
                    ]}
                  >
                    {ch}
                  </Animated.Text>
                ))}
            </View>
          </View>
        </View>

        <Animated.Text
          style={[
            styles.tag,
            center(false),
            { color: c.muted, fontSize: 18 * z },
            {
              opacity: stage.tag ? 1 : 0,
              transform: [{ translateY: stage.tag ? 0 : 10 }],
              transitionProperty: ["opacity", "transform"],
              transitionDuration: [400 * m, 500 * m],
              transitionTimingFunction: ["ease-out", css.ease],
            },
          ]}
        >
          {t("spTag")}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

type RunnerProps = { i: number; kind: (typeof SQUAD)[number]["kind"]; clock: SharedValue<number>; T1: number; T2: number };

/** `.runner`: runs in an ellipse that speeds up, then spirals into the middle. */
function Runner({ i, kind, clock, T1, T2 }: RunnerProps) {
  const { reduceMotion } = useTheme();
  const style = useAnimatedStyle(() => {
    const t = clock.value;
    let ang: number;
    let r: number;
    let sc: number;
    if (t < T1) {
      const k = t / T1;
      ang = 3 * Math.PI * Math.pow(k, 1.6);
      r = R0 + 6 * Math.sin(t / 110);
      sc = Math.min(1, t / 220);
    } else {
      const k = Math.min(1, (t - T1) / (T2 - T1));
      ang = 3 * Math.PI + 2.4 * Math.PI * k;
      r = R0 * (1 - k * k);
      sc = 1 - 0.55 * k;
    }
    const a = ang + (i * 2 * Math.PI) / 3;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a) * 0.5;
    const depth = 0.88 + 0.12 * Math.sin(a);
    const face = Math.sin(a) > 0 ? -1 : 1;
    return {
      opacity: Math.min(1, t / 180),
      zIndex: Math.round(100 + y),
      transform: [{ translateX: x }, { translateY: y }, { scale: sc * depth }, { scaleX: face }],
    };
  });
  return (
    <Animated.View style={[styles.runner, style]}>
      <Animated.View
        style={
          !reduceMotion && {
            animationName: runBob,
            animationDuration: "250ms",
            animationDirection: "alternate",
            animationIterationCount: "infinite",
            animationTimingFunction: "ease-in-out",
            animationDelay: -80 * i,
          }
        }
      >
        <Expert kind={kind} size={92} bobbing={false} />
      </Animated.View>
    </Animated.View>
  );
}

function PoofRing({ color, delay }: { color: string; delay: number }) {
  return (
    <Animated.View
      style={[
        styles.ring,
        { borderColor: color },
        {
          animationName: {
            from: { opacity: 1, borderWidth: 6, transform: [{ scale: 0.2 }] },
            to: { opacity: 0, borderWidth: 1, transform: [{ scale: 3.4 }] },
          },
          animationDuration: "640ms",
          animationDelay: delay,
          animationTimingFunction: css.ease,
          animationFillMode: "both",
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  stage: { width: 320, height: 240, position: "relative" },
  anchor: { position: "absolute", left: "50%", top: "55%", width: 0, height: 0 },
  runner: { position: "absolute", left: -46, top: -46, width: 92, height: 92 },
  ring: { position: "absolute", left: -40, top: -40, width: 80, height: 80, borderRadius: 40, borderWidth: 6, opacity: 0 },
  sparkBox: { position: "absolute", left: -1, top: -1, width: 2, height: 2 },
  wordmark: { position: "absolute", left: 0, right: 0, top: "55%", transform: [{ translateY: "-50%" }], alignItems: "center" },
  perch: { position: "absolute", left: "8%", right: "8%", bottom: "100%", height: 62, marginBottom: -10 },
  pc: { position: "absolute", bottom: 0, width: 60, height: 60, marginLeft: -30 },
  wm: { flexDirection: "row", justifyContent: "center", minHeight: 66 },
  letter: { fontFamily: display[800] },
  tag: { fontFamily: body[400], marginTop: 6 },
});
