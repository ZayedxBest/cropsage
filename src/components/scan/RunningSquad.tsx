import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { Expert, SQUAD } from "@/components/Expert";
import { Sparks, SPARKS_SMALL } from "@/components/Sparks";
import { buzz } from "@/lib/haptics";
import { body, display, useTheme } from "@/theme";
import { css } from "@/theme/motion";

/**
 * While a photo is being checked, something to play with:
 * - the three experts run around a flat oval (the splash's `.runner` / `runBob`) and take turns to
 *   hop (the debate's `hop` / `shadowHop`); tap one and it hops too;
 * - weed sprouts pop up on the ground; tap one to pull it out (sparks, a buzz, and the squad hops
 *   to cheer). A sprout and a number count the ones pulled, so no new text is needed.
 * With Reduce motion the experts stand in a row and nothing moves, but sprouts can still be pulled.
 */

const SIZE = 64;
const STRIP = 132;
/** One lap of the oval. */
const LAP = 4200;
/** A hop every HOP_EVERY ms, in turn. */
const HOP_EVERY = 1300;
/** A new sprout every SPROUT_EVERY ms, at most MAX_SPROUTS at once; each stays SPROUT_LIFE ms. */
const SPROUT_EVERY = 1100;
const MAX_SPROUTS = 3;
const SPROUT_LIFE = 3800;
const SPROUT = 30;

// @keyframes runBob (splash) / hop / shadowHop (debate) / popIn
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
const grow = { from: { opacity: 0, transform: [{ scale: 0.2 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const wilt = { from: { opacity: 1, transform: [{ scale: 1 }] }, to: { opacity: 0, transform: [{ scale: 0.6 }] } };
const pulled = {
  "0%": { opacity: 1, transform: [{ translateY: 0 }, { rotate: "0deg" }, { scale: 1 }] },
  "100%": { opacity: 0, transform: [{ translateY: -44 }, { rotate: "25deg" }, { scale: 1.2 }] },
};
const bump = { "0%": { transform: [{ scale: 1.35 }] }, "100%": { transform: [{ scale: 1 }] } };

type Sprout = { id: number; x: number; y: number; dying: boolean };
type Pull = { id: number; x: number; y: number };

/** `dark`: on the weeds screen's soil-brown panel, where the shadow needs to be darker to show. */
export function RunningSquad({ dark = false }: { dark?: boolean }) {
  const { c, rtl, reduceMotion } = useTheme();
  const [width, setWidth] = useState(0);
  const [hops, setHops] = useState([0, 0, 0]);
  const [sprouts, setSprouts] = useState<Sprout[]>([]);
  const [pulls, setPulls] = useState<Pull[]>([]);
  const [score, setScore] = useState(0);
  const lap = useSharedValue(0);
  const nextId = useRef(1);

  const rx = width ? Math.min(width / 2 - SIZE / 2 - 6, 130) : 0;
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

  // Sprouts come up somewhere on the oval, wilt after a while, and are removed.
  useEffect(() => {
    if (!rx) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const id = setInterval(() => {
      setSprouts((list) => {
        if (list.filter((s) => !s.dying).length >= MAX_SPROUTS) return list;
        const sprout = { id: nextId.current++, x: (Math.random() * 2 - 1) * rx * 0.95, y: (Math.random() * 2 - 1) * 12, dying: false };
        timers.push(setTimeout(() => setSprouts((l) => l.map((s) => (s.id === sprout.id ? { ...s, dying: true } : s))), SPROUT_LIFE));
        timers.push(setTimeout(() => setSprouts((l) => l.filter((s) => s.id !== sprout.id)), SPROUT_LIFE + 320));
        return [...list, sprout];
      });
    }, SPROUT_EVERY);
    return () => {
      clearInterval(id);
      timers.forEach(clearTimeout);
    };
  }, [rx]);

  const pull = (s: Sprout) => {
    setSprouts((l) => l.filter((x) => x.id !== s.id));
    setPulls((p) => [...p.slice(-4), { id: s.id, x: s.x, y: s.y }]);
    setScore((n) => n + 1);
    buzz(10);
    // the squad cheers, one after another
    [0, 1, 2].forEach((i) => setTimeout(() => jump(i), i * 90));
  };

  const shadow = dark ? "rgba(0,0,0,0.32)" : "rgba(0,0,0,0.14)";
  const ink = dark ? c.kWhite : c.ink;

  return (
    <View
      style={styles.strip}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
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
        rx > 0 &&
        SQUAD.map((s, i) => (
          <Runner
            key={s.kind}
            i={i}
            kind={s.kind}
            lap={lap}
            rx={rx}
            hop={hops[i]}
            shadow={shadow}
            onPress={() => {
              buzz(8);
              jump(i);
            }}
          />
        ))
      )}

      {sprouts.map((s) => (
        <Pressable
          key={s.id}
          onPress={() => !s.dying && pull(s)}
          accessible={false}
          hitSlop={12}
          style={[styles.sprout, { transform: [{ translateX: s.x }, { translateY: s.y }], zIndex: Math.round(100 + s.y) }]}
        >
          <Animated.View
            key={s.dying ? "wilt" : "grow"}
            style={[
              styles.sproutIn,
              !reduceMotion && {
                animationName: s.dying ? wilt : grow,
                animationDuration: s.dying ? "320ms" : "360ms",
                animationTimingFunction: s.dying ? "ease-in" : css.pop,
                animationFillMode: "both",
              },
              reduceMotion && s.dying && { opacity: 0 },
            ]}
          >
            <SproutIcon size={SPROUT} />
          </Animated.View>
        </Pressable>
      ))}

      {!reduceMotion &&
        pulls.map((p) => (
          <View key={`p${p.id}`} pointerEvents="none" style={[styles.sprout, { transform: [{ translateX: p.x }, { translateY: p.y }], zIndex: 200 }]}>
            <Animated.View style={[styles.sproutIn, { animationName: pulled, animationDuration: "520ms", animationTimingFunction: css.ease, animationFillMode: "both" }]}>
              <SproutIcon size={SPROUT} />
            </Animated.View>
            <Sparks burst={p.id} offsets={SPARKS_SMALL} size={12} top="30%" colorAt={(i) => (i % 2 ? c.frond : c.amber)} />
          </View>
        ))}

      {score > 0 && (
        <View style={[styles.score, rtl ? { left: 0 } : { right: 0 }, { flexDirection: rtl ? "row-reverse" : "row" }]}>
          <SproutIcon size={18} />
          <Animated.Text
            key={score}
            style={[
              styles.scoreText,
              { color: ink },
              !reduceMotion && { animationName: bump, animationDuration: "300ms", animationTimingFunction: css.pop },
            ]}
          >
            {score}
          </Animated.Text>
        </View>
      )}
    </View>
  );
}

/** A small weed sprout (the design's weed icon, filled). */
function SproutIcon({ size }: { size: number }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 22v-9" stroke="#3E6B2A" strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M12 13c0-4-3-6-7-6 0 4 3 6 7 6z" fill={c.frond} stroke="#3E6B2A" strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M12 11c0-3 2-5 6-5 0 3-2 5-6 5z" fill={c.frond} stroke="#3E6B2A" strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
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

const TIPS = ["tip1", "tip2", "tip3"] as const;
const tipIn = { from: { opacity: 0, transform: [{ translateY: 6 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

/** The design's three farming tips, one at a time, while the check runs. */
export function WaitTips({ color }: { color: string }) {
  const { t, rtl, z, reduceMotion } = useTheme();
  const [n, setN] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const id = setInterval(() => setN((k) => (k + 1) % TIPS.length), 5000);
    return () => clearInterval(id);
  }, []);
  return (
    <Animated.Text
      key={n}
      accessibilityLiveRegion="none"
      style={[
        styles.tip,
        { color, fontSize: 15 * z, lineHeight: 21 * z, textAlign: rtl ? "right" : "left" },
        !reduceMotion && { animationName: tipIn, animationDuration: "380ms", animationTimingFunction: "ease-out" },
      ]}
    >
      {t(TIPS[n])}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  strip: { height: STRIP, marginTop: 14, alignItems: "center", justifyContent: "center" },
  still: { flexDirection: "row", gap: 14 },
  runner: { position: "absolute", left: "50%", top: (STRIP - SIZE) / 2 - 2, marginLeft: -SIZE / 2, width: SIZE, height: SIZE + 8 },
  hopper: { transformOrigin: "50% 100%" },
  shadow: { alignSelf: "center", width: SIZE * 0.6, height: 7, borderRadius: 4, marginTop: -4 },
  // sprouts stand on the oval's ground line (the runners' feet)
  sprout: { position: "absolute", left: "50%", top: (STRIP - SIZE) / 2 - 2 + SIZE - SPROUT + 2, marginLeft: -SPROUT / 2, width: SPROUT, height: SPROUT },
  sproutIn: { transformOrigin: "50% 100%" },
  score: { position: "absolute", top: 0, alignItems: "center", gap: 4 },
  scoreText: { fontFamily: display[800], fontSize: 18, fontVariant: ["tabular-nums"] },
  tip: { marginTop: 6, opacity: 0.85, fontFamily: body[400] },
});
