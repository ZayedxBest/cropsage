import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SPOT_COUNT, spotFractions } from "@/components/photos";
import { ErrorNote } from "@/components/scan/ErrorNote";
import { ScanLayer } from "@/components/scan/ScanLayer";
import { ScanPhoto } from "@/components/scan/ScanPhoto";
import { BigName, Fine, Lead, Meta, Verdict } from "@/components/scan/Verdict";
import { ScanSteps, type StepState } from "@/components/ScanSteps";
import { RunningSquad } from "@/components/scan/RunningSquad";
import { Bar, BackButton, Chip, Spacer } from "@/components/ui/Bar";
import { Btn } from "@/components/ui/Button";
import { Sheet, SheetP, SheetTitle } from "@/components/ui/Sheet";
import { disease, metaLine } from "@/i18n/format";
import { ApiError, diagnose, type ApiErrorKind } from "@/lib/api";
import { startDebate } from "@/lib/debateRun";
import { errorText } from "@/lib/errors";
import { buzz } from "@/lib/haptics";
import { route } from "@/lib/nav";
import { photoForScan } from "@/lib/photo";
import { speak } from "@/lib/speech";
import type { FirstAnswer } from "@/lib/types";
import { useSession } from "@/state/session";
import { display, em, useTheme } from "@/theme";
import { start } from "@/theme/rtl";

const D = 1900;
const T0 = 180;

// @keyframes barFill
const barFill = { from: { width: "0%" as const }, to: { width: "100%" as const } };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `result()`: scan the leaf photo, then show the base model's first answer. */
export default function Result() {
  const { c, t, lang, rtl, z, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const photo = useSession((s) => s.photo);

  const [loading, setLoading] = useState(true);
  const [run, setRun] = useState(0);
  const [seen, setSeen] = useState<boolean[]>(() => Array(SPOT_COUNT).fill(false));
  const [found, setFound] = useState(0);
  const [steps, setSteps] = useState<[StepState, StepState]>(["now", "idle"]);
  const [sheet, setSheet] = useState(false);
  const [answer, setAnswer] = useState<FirstAnswer | null>(null);
  const [error, setError] = useState<ApiErrorKind | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** Bumped on every scan and on blur, so a stale scan can't update the screen. */
  const scanId = useRef(0);

  const W = Math.min(winW, 440);
  const scanH = Math.min(0.54 * winH, 460);
  const restH = Math.min(0.46 * winH, 380);

  const stop = () => {
    scanId.current++;
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  /**
   * The beam sweeps while the photo goes to the base model. The answer shows once both the sweep
   * and the server are done, so a fast answer still gets the design's full scan.
   */
  const scan = () => {
    stop();
    const me = scanId.current;
    const live = () => scanId.current === me;
    const d = reduceMotion ? 0 : D;
    const t0 = reduceMotion ? 0 : T0;
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(() => live() && fn(), ms));
    setLoading(true);
    setError(null);
    setAnswer(null);
    setRun((n) => n + 1);
    setSeen(Array(SPOT_COUNT).fill(false));
    setFound(0);
    setSteps(["now", "idle"]);

    // The beam reaches each drawn spot in turn (sample photo only: a real photo has no marked spots).
    if (!photo) {
      spotFractions(W, scanH)
        .map((f, i) => ({ f, i }))
        .sort((a, b) => a.f - b.f)
        .forEach(({ f, i }) =>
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

    const request = (async () => {
      const b64 = await photoForScan(photo, "leaf");
      useSession.setState({ photoB64: b64 });
      const first = await diagnose(b64, lang);
      useSession.setState({ first });
      return first;
    })();

    (async () => {
      try {
        const [first] = await Promise.all([request, wait(t0 + d + 520)]);
        if (!live()) return;
        setSteps(["done", "done"]);
        buzz([12, 40, 20]);
        await wait(reduceMotion ? 300 : 480);
        if (!live()) return;
        setAnswer(first);
        setLoading(false);
        speak(
          first.recognized
            ? `${t("looksLike")} ${disease(lang, first.diseaseId)}. ${metaLine(t, lang, first.diseaseId, first.sureness)}`
            : t("unrecognized"),
        );
      } catch (e) {
        await wait(t0 + d);
        if (live()) setError(e instanceof ApiError ? e.kind : "server");
      }
    })();
  };

  // go("result") always scans again, including when coming back from the expert check.
  useFocusEffect(
    useCallback(() => {
      scan();
      return stop;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const back = () => router.back();
  const secondOpinion = () => {
    setSheet(false);
    const { photoB64, first } = useSession.getState();
    if (photoB64 && first) startDebate(photoB64, first);
    router.push(route("/checking"));
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
        <ScanPhoto kind="leaf" height={loading ? scanH : restH} rings={seen}>
          {loading && !error && <ScanLayer key={run} height={scanH} />}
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
            {error ? <ErrorNote message={errorText(error, t)} color={c.ink} onRetry={scan} /> : <RunningSquad />}
          </Verdict>
        ) : answer?.recognized ? (
          <Verdict tone="amber" fill rise>
            <Lead color={c.kInk}>{t("looksLike")}</Lead>
            <BigName color={c.kInk}>{disease(lang, answer.diseaseId)}</BigName>
            <Meta color={c.kInk}>{metaLine(t, lang, answer.diseaseId, answer.sureness)}</Meta>
            <View style={[styles.actions, { paddingBottom: insets.bottom }]}>
              <Btn variant="dark" label={t("second")} sub={t("secondSub")} onPress={secondOpinion} />
              <Btn variant="line" label={t("whatDo")} color={c.kInk} onPress={() => setSheet(true)} />
              <Fine color={c.kInk}>{t("agro")}</Fine>
            </View>
          </Verdict>
        ) : (
          // The base model didn't recognize the photo (not a leaf, or not a class we know).
          <Verdict tone="amber" fill rise>
            <Meta color={c.kInk}>{t("unrecognized")}</Meta>
            <View style={[styles.actions, { paddingBottom: insets.bottom }]}>
              <Btn variant="dark" label={t("retake")} onPress={back} />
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
