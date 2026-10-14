import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";

import type { StringKey } from "@/i18n";
import { buzz } from "@/lib/haptics";
import { useOb } from "@/state/onboarding";
import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center, row, start } from "@/theme/rtl";
import { Expert, SQUAD } from "../Expert";
import { Tick } from "./ObTile";

const hop = {
  "0%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "25%": { transform: [{ translateY: 2 }, { scaleX: 1.06 }, { scaleY: 0.9 }] },
  "55%": { transform: [{ translateY: -20 }, { scaleX: 0.96 }, { scaleY: 1.06 }] },
  "80%": { transform: [{ translateY: 0 }, { scaleX: 1.04 }, { scaleY: 0.95 }] },
  "100%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
};
const bubPop = { from: { opacity: 0.6, transform: [{ scale: 0.85 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const tagIn = { from: { opacity: 0, transform: [{ scale: 0.7 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };

/** Step 5, "Meet your experts": tap each one to hear who they are. */
export function MeetExperts() {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const { width } = useWindowDimensions();
  const ob = useOb((s) => s.ob);
  const patch = useOb((s) => s.patch);
  const [hops, setHops] = useState([0, 0, 0]);
  const [swap, setSwap] = useState<{ dir: "R" | "L"; key: number } | null>(null);
  const [stageW, setStageW] = useState(0);
  const sel = ob.sel;
  const m = reduceMotion ? 0 : 1;
  const charSize = Math.min(96, 0.24 * width);

  const hopOne = (i: number) => setHops((h) => h.map((n, j) => (j === i ? n + 1 : n)));

  // When all three have been met: everyone hops in turn.
  useEffect(() => {
    if (!ob.allSaid) return;
    const timers = [
      setTimeout(() => {
        [0, 1, 2].forEach((j) => timers.push(setTimeout(() => hopOne(j), j * 90)));
        buzz([10, 30, 16]);
      }, 350),
    ];
    return () => timers.forEach(clearTimeout);
  }, [ob.allSaid]);

  const tap = (i: number) => {
    const fresh = !ob.met.includes(i);
    const met = fresh ? [...ob.met, i] : ob.met;
    const prev = sel;
    const allNow = met.length === 3 && !ob.allSaid;
    patch({ met, sel: i, ...(allNow ? { allSaid: true } : null) });
    hopOne(i);
    if (prev !== i) setSwap((s) => ({ dir: i > prev ? "R" : "L", key: (s?.key ?? 0) + 1 }));
    buzz(fresh ? 10 : 5);
  };

  // cardR slides in from the right, cardL from the left; mirrored in Arabic
  const fromX = swap ? ((swap.dir === "R") !== rtl ? 28 : -28) : 0;

  return (
    <View style={styles.meet}>
      <View style={[styles.stage, row(rtl)]} onLayout={(e) => setStageW(e.nativeEvent.layout.width)}>
        {stageW > 0 && (
          <Animated.View
            key={rtl ? "rtl" : "ltr"}
            pointerEvents="none"
            style={[
              styles.spot,
              rtl ? { right: 0 } : { left: 0 },
              {
                width: stageW / 3,
                experimental_backgroundImage: "radial-gradient(ellipse at center, rgba(47,122,68,0.20) 0%, rgba(47,122,68,0) 70%)",
                transform: [{ translateX: (sel * stageW * (rtl ? -1 : 1)) / 3 }],
                transitionProperty: "transform",
                transitionDuration: 520 * m,
                transitionTimingFunction: css.slideSoft,
              },
            ]}
          />
        )}
        {SQUAD.map((s, i) => {
          const isSel = i === sel;
          const met = ob.met.includes(i);
          return (
            <Pressable
              key={s.kind}
              style={styles.mxHit}
              onPress={() => tap(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSel }}
              accessibilityLabel={t(s.name)}
            >
              <Animated.View
                style={[
                  styles.mx,
                  {
                    opacity: isSel ? 1 : met ? 0.85 : 0.7,
                    filter: isSel ? "saturate(1)" : met ? "saturate(0.7)" : "saturate(0.45)",
                    transform: [{ scale: isSel ? 1.1 : 0.84 }],
                    transitionProperty: ["transform", "opacity"],
                    transitionDuration: [420 * m, 300 * m],
                    transitionTimingFunction: [css.bounce, "ease-out"],
                  },
                ]}
              >
                <Animated.View
                  style={[
                    styles.bub,
                    { backgroundColor: c.film },
                    {
                      opacity: isSel ? 1 : 0,
                      transform: [{ scale: isSel ? 0.9 : 0.4 }],
                      transitionProperty: ["opacity", "transform"],
                      transitionDuration: [180 * m, 380 * m],
                      transitionTimingFunction: ["ease-out", css.pop],
                    },
                  ]}
                >
                  <Text style={[styles.bubText, { color: c.ink, fontSize: 15 * z }]}>{t(`hi${i}` as StringKey)}</Text>
                </Animated.View>
                <Animated.View
                  key={hops[i]}
                  style={[
                    { width: charSize, height: charSize, transformOrigin: "50% 100%" },
                    hops[i] > 0 && !reduceMotion && { animationName: hop, animationDuration: "480ms", animationTimingFunction: css.pop },
                  ]}
                >
                  <Expert kind={s.kind} size={charSize} />
                </Animated.View>
                <View style={styles.shadow} />
                <Tick on={met} style={[{ top: undefined, bottom: 6 }, rtl ? { left: 10 } : { right: 10 }]} />
              </Animated.View>
            </Pressable>
          );
        })}
      </View>

      <Animated.View
        key={swap?.key ?? 0}
        accessibilityLiveRegion="polite"
        style={[
          styles.card,
          { backgroundColor: c.film },
          swap &&
            !reduceMotion && {
              animationName: { from: { opacity: 0, transform: [{ translateX: fromX }] }, to: { opacity: 1, transform: [{ translateX: 0 }] } },
              animationDuration: "440ms",
              animationTimingFunction: css.cardSwap,
            },
        ]}
      >
        <MeetCard i={sel} animateTags={!!swap} />
      </Animated.View>

      <View style={[styles.dots, row(rtl)]} accessibilityElementsHidden>
        {[0, 1, 2].map((i) => {
          const on = ob.met.includes(i);
          return (
            <Animated.View
              key={i}
              style={{
                width: on ? 22 : 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: on ? c.muted : c.line,
                transitionProperty: ["width", "backgroundColor"],
                transitionDuration: [320 * m, 220 * m],
                transitionTimingFunction: [css.ease, "ease"],
              }}
            />
          );
        })}
      </View>

      <Animated.Text
        key={ob.allSaid ? "all" : "hint"}
        style={[
          styles.hint,
          center(rtl),
          { color: ob.met.length === 3 ? c.ink : c.muted, fontSize: 15 * z, fontFamily: ob.allSaid ? body[600] : body[400] },
          ob.allSaid && !reduceMotion && { animationName: bubPop, animationDuration: "380ms", animationTimingFunction: css.pop },
        ]}
      >
        {ob.met.length === 3 ? t("ob5All") : t("ob5Hint")}
      </Animated.Text>
    </View>
  );
}

/** `meetCard(i)`: name, role, what they say and what they look at. */
function MeetCard({ i, animateTags }: { i: number; animateTags: boolean }) {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const s = SQUAD[i];
  return (
    <>
      <View style={[styles.head, row(rtl)]}>
        <View style={[styles.av, { backgroundColor: c.paper }]}>
          <View style={{ marginTop: 2 }}>
            <Expert kind={s.kind} size={52} bobbing={false} />
          </View>
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={[styles.name, start(rtl), { color: c.ink, fontSize: 21 * z, letterSpacing: em(-0.02, 21 * z) }]}>{t(s.name)}</Text>
          <Text style={[styles.role, start(rtl), { color: c.muted, fontSize: 14 * z }]}>{t(`role${i}` as StringKey)}</Text>
        </View>
        <Text style={[styles.model, rtl ? { marginRight: "auto" } : { marginLeft: "auto" }, { color: c.muted, fontSize: 13 * z }]}>{s.model}</Text>
      </View>
      <Text style={[styles.line, start(rtl), { color: c.ink, fontSize: 17 * z, lineHeight: 17 * z * 1.4 }]}>{t(`meet${i}` as StringKey)}</Text>
      <View style={[styles.looks, row(rtl)]}>
        {[0, 1, 2].map((k) => (
          <Animated.View
            key={k}
            style={[
              styles.look,
              { borderColor: c.line },
              animateTags &&
                !reduceMotion && {
                  animationName: tagIn,
                  animationDuration: "340ms",
                  animationDelay: 120 + k * 60,
                  animationTimingFunction: css.bounce,
                  animationFillMode: "both",
                },
            ]}
          >
            <Text style={[styles.lookText, { color: c.muted, fontSize: 13 * z }]}>{t(`look${i}_${k}` as StringKey)}</Text>
          </Animated.View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  meet: { gap: 14 },
  stage: { alignItems: "flex-end", paddingTop: 40, position: "relative" },
  spot: { position: "absolute", bottom: 0, height: 34, borderRadius: 999 },
  mxHit: { flex: 1, zIndex: 1 },
  mx: { alignItems: "center", justifyContent: "flex-end", transformOrigin: "50% 100%" },
  bub: { position: "absolute", bottom: "100%", marginBottom: 6, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 14, transformOrigin: "50% 100%" },
  bubText: { fontFamily: body[700] },
  shadow: { width: 58, height: 8, borderRadius: 29, backgroundColor: "rgba(0,0,0,0.12)", marginTop: -2 },
  card: { borderRadius: 24, paddingTop: 16, paddingHorizontal: 18, paddingBottom: 18 },
  head: { alignItems: "center", gap: 12 },
  av: { width: 46, height: 46, borderRadius: 23, overflow: "hidden", alignItems: "center", flexShrink: 0 },
  name: { fontFamily: display[800], lineHeight: 24 },
  role: { fontFamily: body[600], marginTop: 2 },
  model: { fontFamily: body[400], alignSelf: "flex-start" },
  line: { fontFamily: body[500], marginTop: 12, marginBottom: 10 },
  looks: { flexWrap: "wrap", gap: 6 },
  look: { borderWidth: 1.5, borderRadius: 12, paddingVertical: 4, paddingHorizontal: 10 },
  lookText: { fontFamily: body[600] },
  dots: { justifyContent: "center", gap: 6 },
  hint: { margin: 0 },
});
