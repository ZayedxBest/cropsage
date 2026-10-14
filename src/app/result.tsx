import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SPOT_COUNT, spotFractions } from "@/components/photos";
import { ScanLayer } from "@/components/scan/ScanLayer";
import { ScanPhoto } from "@/components/scan/ScanPhoto";
import { BigName, Fine, Lead, Meta, Verdict } from "@/components/scan/Verdict";
import { ScanSteps, type StepState } from "@/components/ScanSteps";
import { Bar, BackButton, Chip, Spacer } from "@/components/ui/Bar";
import { Btn } from "@/components/ui/Button";
import { Sheet, SheetP, SheetTitle } from "@/components/ui/Sheet";
import { buzz } from "@/lib/haptics";
import { route } from "@/lib/nav";
import { speak } from "@/lib/speech";
import { useSession } from "@/state/session";
import { display, em, useTheme } from "@/theme";
import { start } from "@/theme/rtl";

const D = 1900;
const T0 = 180;

// @keyframes barFill
const barFill = { from: { width: "0%" as const }, to: { width: "100%" as const } };

/** `result()`: scan the leaf photo, then show the first, unsure answer. */
export default function Result() {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const photo = useSession((s) => s.photo);

  const [loading, setLoading] = useState(true);
  const [run, setRun] = useState(0);
  const [seen, setSeen] = useState<boolean[]>(() => Array(SPOT_COUNT).fill(false));
  const [found, setFound] = useState(0);
  const [steps, setSteps] = useState<[StepState, StepState]>(["now", "idle"]);
  const [sheet, setSheet] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const W = Math.min(winW, 440);
  const scanH = Math.min(0.54 * winH, 460);
  const restH = Math.min(0.46 * winH, 380);

  // go("result") always scans again, including when coming back from the expert check.
  useFocusEffect(
    useCallback(() => {
      const reduce = reduceMotion;
      const d = reduce ? 0 : D;
      const t0 = reduce ? 0 : T0;
      const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
      setLoading(true);
      setRun((n) => n + 1);
      setSeen(Array(SPOT_COUNT).fill(false));
      setFound(0);
      setSteps(["now", "idle"]);

      // The beam reaches each spot in turn (sample photo only: a real photo has no marked spots).
      if (!photo) {
        const order = spotFractions(W, scanH)
          .map((f, i) => ({ f, i }))
          .sort((a, b) => a.f - b.f);
        order.forEach(({ f, i }) =>
          at(t0 + f * d, () => {
            setSeen((s) => s.map((v, j) => v || j === i));
            setFound((n) => n + 1);
            buzz(8);
          }),
        );
      }
      at(t0 + d, () => {
        setSteps(["done", "now"]);
        buzz(8);
      });
      at(t0 + d + 520, () => {
        setSteps(["done", "done"]);
        buzz([12, 40, 20]);
      });
      at(t0 + d + (reduce ? 300 : 1000), () => {
        setLoading(false);
        speak(`${t("looksLike")} ${t("late")}. ${t("metaNotSure")}`);
      });

      return () => {
        timers.current.forEach(clearTimeout);
        timers.current = [];
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const back = () => router.back();
  const secondOpinion = () => {
    setSheet(false);
    router.push(route("/checking"));
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
        <ScanPhoto kind="leaf" height={loading ? scanH : restH} rings={seen}>
          {loading && <ScanLayer key={run} height={scanH} />}
        </ScanPhoto>

        {loading ? (
          <Verdict tone="wait" fill>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={[styles.sbHead, start(rtl), { color: c.ink, fontSize: 26 * z, letterSpacing: em(-0.02, 26 * z) }]}
            >
              {t("looking")}
            </Text>
            <View style={[styles.sbBar, { backgroundColor: c.line }]}>
              <Animated.View
                key={`${run}-${rtl ? "rtl" : "ltr"}`}
                style={[
                  styles.sbFill,
                  { experimental_backgroundImage: `linear-gradient(90deg, ${c.amberHi}, ${c.amber})`, backgroundColor: c.amber },
                  rtl ? { alignSelf: "flex-end" } : null,
                  {
                    animationName: barFill,
                    animationDuration: reduceMotion ? 1 : D,
                    animationDelay: reduceMotion ? 0 : T0,
                    animationTimingFunction: "linear",
                    animationFillMode: "both",
                  },
                ]}
              />
            </View>
            <ScanSteps
              steps={[
                { label: t("stepSpots"), state: steps[0], note: found ? t("spotsN").replace("{n}", String(found)) : undefined, noteKey: found },
                { label: t("stepMatch"), state: steps[1] },
              ]}
            />
          </Verdict>
        ) : (
          <Verdict tone="amber" fill rise>
            <Lead color={c.kInk}>{t("looksLike")}</Lead>
            <BigName color={c.kInk}>{t("late")}</BigName>
            <Meta color={c.kInk}>{t("metaNotSure")}</Meta>
            <View style={[styles.actions, { paddingBottom: insets.bottom }]}>
              <Btn variant="dark" label={t("second")} sub={t("secondSub")} onPress={secondOpinion} />
              <Btn variant="line" label={t("whatDo")} color={c.kInk} onPress={() => setSheet(true)} />
              <Fine color={c.kInk}>{t("agro")}</Fine>
            </View>
          </Verdict>
        )}
      </ScrollView>

      <Bar over style={{ top: insets.top }}>
        <BackButton surface="over" onPress={back} />
        <Spacer />
        <Chip surface="over" label={t("retake")} onPress={back} />
      </Bar>

      <Sheet visible={sheet} onClose={() => setSheet(false)}>
        <SheetTitle>{t("whatDoTitle")}</SheetTitle>
        <SheetP>{t("whatDo1")}</SheetP>
        <SheetP>{t("whatDo2")}</SheetP>
        <View style={styles.sheetBtns}>
          <Btn variant="dark" label={t("second")} onPress={secondOpinion} />
          <Btn variant="line" label={t("close")} color={c.ink} onPress={() => setSheet(false)} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  sbHead: { fontFamily: display[800] },
  sbBar: { height: 6, borderRadius: 3, marginTop: 16, marginBottom: 6, overflow: "hidden" },
  sbFill: { height: "100%", borderRadius: 3 },
  actions: { gap: 10, marginTop: "auto", paddingTop: 24 },
  sheetBtns: { gap: 8, marginTop: 8 },
});
