import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScanLayer } from "@/components/scan/ScanLayer";
import { ScanPhoto } from "@/components/scan/ScanPhoto";
import { BigName, Meta, Verdict } from "@/components/scan/Verdict";
import { Bar, BackButton, Chip, Spacer } from "@/components/ui/Bar";
import { Btn } from "@/components/ui/Button";
import { buzz } from "@/lib/haptics";
import { goHome } from "@/lib/nav";
import { speak } from "@/lib/speech";
import { useChecks } from "@/state/checks";
import { toast } from "@/state/session";
import { body, display, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";

const D = 1900;
const T0 = 180;
/** Box positions as % of the photo (left, top); each is 20% × 24%. */
const BOXES: [number, number][] = [
  [13, 16],
  [56, 35],
  [28, 60],
];

const barFill = { from: { width: "0%" as const }, to: { width: "100%" as const } };
const boxIn = { from: { opacity: 0, transform: [{ scale: 1.35 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const badge = { from: { transform: [{ scale: 0 }] }, to: { transform: [{ scale: 1 }] } };
const popIn = { from: { opacity: 0, transform: [{ scale: 0.55 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const fadeIn2 = { from: { opacity: 0, transform: [{ translateY: 6 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };
const liveUp = { from: { opacity: 0, transform: [{ translateY: 16 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

/** `weeds()`: scan the field photo top to bottom, mark each weed, then list them. */
export default function Weeds() {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const add = useChecks((s) => s.add);
  // Opened from a saved check: no scan, no Save, no Retake (`S.backTo` + `S.noScan`).
  const { from } = useLocalSearchParams<{ from?: string }>();
  const noScan = !!from;

  const [loading, setLoading] = useState(!noScan);
  const [seen, setSeen] = useState<boolean[]>(() => BOXES.map(() => noScan));
  const [popped, setPopped] = useState<boolean[]>(() => BOXES.map(() => false));
  const [live, setLive] = useState(0);
  const [hi, setHi] = useState<number | null>(null);

  const W = Math.min(width, 440);
  const H = (W * 3) / 4;

  useEffect(() => {
    if (noScan) return;
    const reduce = reduceMotion;
    const d = reduce ? 0 : D;
    const t0 = reduce ? 0 : T0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    // weeds are found as the beam passes their middles
    BOXES.map(([, top], i) => ({ i, f: (top + 12) / 100 }))
      .sort((a, b) => a.f - b.f)
      .forEach(({ i, f }) =>
        at(t0 + f * d, () => {
          setSeen((s) => s.map((v, j) => v || j === i));
          setPopped((s) => s.map((v, j) => v || j === i));
          setLive((n) => n + 1);
          buzz(8);
        }),
      );
    at(t0 + d + 140, () => buzz([12, 40, 20]));
    at(t0 + d + (reduce ? 300 : 700), () => {
      setLoading(false);
      speak(`${t("pullOut")}. ${t("pullSub")}`);
    });
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = () => {
    add({ t: "rWeeds", kind: "field" });
    goHome();
    toast(t("saved"));
  };

  const m = reduceMotion ? 0 : 1;
  const white = c.kWhite;

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <Bar>
        <BackButton onPress={() => router.back()} />
        <Spacer />
        {!from && <Chip label={t("retake")} onPress={() => router.back()} />}
      </Bar>
      <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
        <ScanPhoto kind="field" height={H}>
          {BOXES.map(([l, tp], i) => {
            const on = hi === i;
            const dim = hi !== null && !on;
            return (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={[
                  styles.box,
                  { left: `${l}%`, top: `${tp}%`, borderColor: c.amber, borderWidth: on ? 6 : 4 },
                  {
                    opacity: seen[i] ? (dim ? 0.4 : 1) : 0,
                    transitionProperty: "opacity",
                    transitionDuration: 160 * m,
                    transitionTimingFunction: "ease-out",
                  },
                ]}
              >
                <Animated.View
                  key={popped[i] ? "pop" : "rest"}
                  style={[StyleSheet.absoluteFill, popped[i] && !reduceMotion && { animationName: boxIn, animationDuration: "420ms", animationTimingFunction: css.pop }]}
                >
                  <Animated.View
                    key={rtl ? "rtl" : "ltr"}
                    style={[
                      styles.badge,
                      rtl ? { right: -20 } : { left: -20 },
                      { backgroundColor: c.amber },
                      popped[i] &&
                        !reduceMotion && { animationName: badge, animationDuration: "360ms", animationDelay: 140, animationTimingFunction: css.pop, animationFillMode: "both" },
                    ]}
                  >
                    <Text style={[styles.badgeText, { color: c.kInk }]}>{i + 1}</Text>
                  </Animated.View>
                </Animated.View>
              </Animated.View>
            );
          })}
          {loading && <ScanLayer height={H} />}
        </ScanPhoto>

        {loading ? (
          <Verdict tone="soil" fill>
            <BigName color={white} min={34} vw={10} max={42} style={{ marginBottom: 4 }}>
              {t("wbTitle")}
            </BigName>
            <Meta color={white} style={{ opacity: 0.85 }}>
              {t("wbSub")}
            </Meta>
            <View style={[styles.sbBar, { backgroundColor: "rgba(255,255,255,0.14)" }]}>
              <Animated.View
                key={rtl ? "rtl" : "ltr"}
                style={[
                  styles.sbFill,
                  { backgroundColor: c.amber, experimental_backgroundImage: `linear-gradient(90deg, ${c.amberHi}, ${c.amber})` },
                  rtl ? { alignSelf: "flex-end" } : null,
                  { animationName: barFill, animationDuration: reduceMotion ? 1 : D, animationDelay: reduceMotion ? 0 : T0, animationTimingFunction: "linear", animationFillMode: "both" },
                ]}
              />
            </View>
            <View style={styles.liveList} accessibilityLiveRegion="polite">
              {Array.from({ length: live }, (_, n) => (
                <Animated.View
                  key={n}
                  style={
                    !reduceMotion && {
                      animationName: { from: { opacity: 0, transform: [{ translateX: rtl ? 18 : -18 }] }, to: { opacity: 1, transform: [{ translateX: 0 }] } },
                      animationDuration: "420ms",
                      animationTimingFunction: css.brackets,
                      animationFillMode: "both",
                    }
                  }
                >
                  <View style={[styles.wlRow, row(rtl), n === 0 && styles.firstRow, { minHeight: 58 * z }]}>
                    <Animated.View
                      style={[
                        styles.wlBadge,
                        { backgroundColor: c.amber },
                        !reduceMotion && { animationName: popIn, animationDuration: "380ms", animationDelay: 80, animationTimingFunction: css.pop, animationFillMode: "both" },
                      ]}
                    >
                      <Text style={[styles.badgeText, { color: c.kInk }]}>{n + 1}</Text>
                    </Animated.View>
                    <Text style={[styles.rowText, start(rtl), { color: white, fontSize: 18 * z }]}>{t("weedName")}</Text>
                  </View>
                </Animated.View>
              ))}
            </View>
          </Verdict>
        ) : (
          <Verdict tone="soil" fill rise={noScan}>
            <Animated.View style={!noScan && !reduceMotion ? { animationName: fadeIn2, animationDuration: "380ms", animationTimingFunction: "ease-out" } : undefined}>
              <BigName color={white} min={38} vw={11} max={46}>
                {t("pullOut")}
              </BigName>
              <Meta color={white}>{t("pullSub")}</Meta>
            </Animated.View>
            <View style={styles.wList}>
              {BOXES.map((_, i) => (
                <WeedRow
                  key={i}
                  n={i + 1}
                  first={i === 0}
                  on={hi === i}
                  onPress={() => setHi((h) => (h === i ? null : i))}
                />
              ))}
            </View>
            {!from && (
              <Animated.View
                style={[
                  styles.actions,
                  { paddingBottom: insets.bottom + 3 },
                  !noScan &&
                    !reduceMotion && { animationName: liveUp, animationDuration: "460ms", animationDelay: 120, animationTimingFunction: css.ease, animationFillMode: "both" },
                ]}
              >
                <Btn variant="amber" label={t("save")} onPress={save} />
              </Animated.View>
            )}
          </Verdict>
        )}
      </ScrollView>
    </View>
  );
}

/** `.w-list button`: tap to highlight that weed on the photo. */
function WeedRow({ n, first, on, onPress }: { n: number; first: boolean; on: boolean; onPress: () => void }) {
  const { c, t, rtl, z } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${t("showWeed")} ${n}`}
    >
      <View style={[styles.wlRow, row(rtl), first && styles.firstRow, { minHeight: 58 * z }]}>
        <View style={[styles.wlBadge, { backgroundColor: c.amber }]}>
          <Text style={[styles.badgeText, { color: c.kInk }]}>{n}</Text>
        </View>
        <Text style={[styles.rowText, start(rtl), { color: on ? c.amber : c.kWhite, fontSize: 18 * z, fontFamily: on ? body[600] : body[400] }]}>
          {t("weedName")}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  box: { position: "absolute", width: "20%", height: "24%", borderRadius: 12 },
  badge: { position: "absolute", top: -20, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: display[800], fontSize: 16 },
  sbBar: { height: 6, borderRadius: 3, marginTop: 16, marginBottom: 6, overflow: "hidden" },
  sbFill: { height: "100%", borderRadius: 3 },
  liveList: { marginTop: 10 },
  wList: { marginTop: 16 },
  wlRow: {
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.18)",
  },
  firstRow: { borderTopWidth: 0 },
  wlBadge: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  rowText: { flex: 1, fontFamily: body[400] },
  actions: { gap: 10, marginTop: "auto", paddingTop: 24 },
});
