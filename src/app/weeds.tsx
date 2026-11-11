import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScanLayer } from "@/components/scan/ScanLayer";
import { RunningSquad, WaitTips } from "@/components/scan/RunningSquad";
import { WaitBar } from "@/components/scan/WaitBar";
import { ScanPhoto } from "@/components/scan/ScanPhoto";
import { About, WeedBoxes, WeedList, WeedOverlay, weedName, weedRowStyles } from "@/components/weeds/WeedResult";
import { BigName, Meta, Verdict } from "@/components/scan/Verdict";
import { Bar, BackButton, Chip, Spacer } from "@/components/ui/Bar";
import { Btn } from "@/components/ui/Button";
import { buzz } from "@/lib/haptics";
import { ErrorNote } from "@/components/scan/ErrorNote";
import { weedCount } from "@/i18n/format";
import { ApiError, findWeeds, type ApiErrorKind } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { goHome } from "@/lib/nav";
import { photoForScan } from "@/lib/photo";
import { saveCheck } from "@/lib/sync";
import type { Weed, WeedNote } from "@/lib/types";
import { speak } from "@/lib/speech";
import { useChecks } from "@/state/checks";
import { toast, useSession } from "@/state/session";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";

const D = 1900;
const T0 = 180;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const popIn = { from: { opacity: 0, transform: [{ scale: 0.55 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const fadeIn2 = { from: { opacity: 0, transform: [{ translateY: 6 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };
const liveUp = { from: { opacity: 0, transform: [{ translateY: 16 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

/** `weeds()`: scan the field photo top to bottom, mark each weed, then list them. */
export default function Weeds() {
  const { c, t, rtl, z, reduceMotion, lang } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // Opened from a saved check: no scan, no Save, no Retake (`S.backTo` + `S.noScan`).
  const { from, checkId } = useLocalSearchParams<{ from?: string; checkId?: string }>();
  const saved = useChecks((s) => (checkId ? s.checks.find((ch) => ch.id === checkId) : undefined));
  const noScan = !!from;
  const savedField = saved?.result?.kind === "field" ? saved.result : null;
  const savedWeeds = savedField?.weeds ?? null;

  const [weeds, setWeeds] = useState<Weed[]>(() => savedWeeds ?? []);
  const [loading, setLoading] = useState(!noScan);
  const [seen, setSeen] = useState<boolean[]>(() => (savedWeeds ?? []).map(() => noScan));
  const [popped, setPopped] = useState<boolean[]>(() => (savedWeeds ?? []).map(() => false));
  const [live, setLive] = useState(0);
  const [hi, setHi] = useState<number | null>(null);
  const [notes, setNotes] = useState<WeedNote[]>(() => savedField?.notes ?? []);
  const [otherNotes, setOtherNotes] = useState<string[]>(() => savedField?.otherNotes ?? []);
  const [error, setError] = useState<ApiErrorKind | null>(null);
  /** The weed service has answered (the bar runs to the end, the beam stops). */
  const [arrived, setArrived] = useState(false);
  const [run, setRun] = useState(0);
  /** The weed service's picture of the plant masks, shown under the boxes once it has loaded. */
  const [overlay, setOverlay] = useState<string | null>(() => saved?.overlayUrl ?? null);
  const scanId = useRef(0);

  const W = Math.min(width, 440);
  const H = (W * 3) / 4;

  /**
   * The beam sweeps while the photo goes to the weed detector. Each weed pops in when the beam
   * passes its middle, or straight away if the beam is already past it when the answer arrives.
   */
  const scan = () => {
    const me = ++scanId.current;
    const isLive = () => scanId.current === me;
    const d = reduceMotion ? 0 : D;
    const t0 = reduceMotion ? 0 : T0;
    setError(null);
    setArrived(false);
    setLoading(true);
    setWeeds([]);
    setNotes([]);
    setOtherNotes([]);
    setSeen([]);
    setPopped([]);
    setLive(0);
    setHi(null);
    setOverlay(null);
    setRun((n) => n + 1);
    const started = Date.now();

    (async () => {
      try {
        const b64 = await photoForScan(useSession.getState().photo, "field");
        useSession.setState({ photoB64: b64, overlayId: null });
        const { weeds: found, notes: n, otherNotes: other, overlayId, overlayUrl } = await findWeeds(b64);
        if (!isLive()) return;
        setArrived(true);
        setOverlay(overlayUrl ?? null);
        useSession.setState({ overlayId });
        setWeeds(found);
        setNotes(n);
        setOtherNotes(other);
        setSeen(found.map(() => false));
        setPopped(found.map(() => false));
        // weeds are found as the beam passes their middles (they arrive sorted top first)
        let last = 0;
        for (const [i, w] of found.entries()) {
          const due = t0 + (w.y + w.h / 2) * d;
          const now = Date.now() - started;
          await wait(Math.max(due - now, i === 0 ? 0 : last + 120 - now));
          if (!isLive()) return;
          last = Date.now() - started;
          setSeen((s) => s.map((v, j) => v || j === i));
          setPopped((s) => s.map((v, j) => v || j === i));
          setLive((n) => n + 1);
          buzz(8);
        }
        await wait(Math.max(0, t0 + d + 140 - (Date.now() - started)));
        if (!isLive()) return;
        buzz([12, 40, 20]);
        await wait(reduceMotion ? 300 : 560);
        if (!isLive()) return;
        setLoading(false);
        speak(found.length ? `${weedCount(t, found.length, "pullOut")}. ${t("pullSub")}` : t("noWeeds"));
      } catch (e) {
        await wait(Math.max(0, t0 + d - (Date.now() - started)));
        if (isLive()) setError(e instanceof ApiError ? e.kind : "server");
      }
    })();
  };

  const stopScan = () => {
    scanId.current++;
  };

  useEffect(() => {
    // Start on the next tick so the first frame renders before the scan begins.
    const id = noScan ? undefined : setTimeout(scan, 0);
    return () => {
      clearTimeout(id);
      stopScan();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = () => {
    const { photoB64, photo, overlayId } = useSession.getState();
    saveCheck({ kind: "field", weeds, notes, otherNotes }, photoB64, !photo, overlayId);
    goHome();
    toast(t("saved"));
  };

  const white = c.kWhite;

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <Bar>
        <BackButton onPress={() => router.back()} />
        <Spacer />
        {!from && <Chip label={t("retake")} onPress={() => router.back()} />}
      </Bar>
      <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
        <ScanPhoto kind="field" height={H} uri={saved ? (saved.photoUri ?? saved.photoUrl) : undefined}>
          {overlay && <WeedOverlay uri={overlay} onError={() => setOverlay(null)} />}
          <WeedBoxes weeds={weeds} seen={seen} popped={popped} hi={hi} />
          {loading && !error && <ScanLayer key={run} height={H} waiting={!arrived} />}
        </ScanPhoto>

        {loading ? (
          <Verdict tone="soil" fill>
            <BigName color={white} min={34} vw={10} max={42} style={{ marginBottom: 4 }}>
              {t("wbTitle")}
            </BigName>
            <Meta color={white} style={{ opacity: 0.85 }}>
              {t("wbSub")}
            </Meta>
            <WaitBar kind="field" runKey={run} done={arrived} stopped={!!error} track="rgba(255,255,255,0.14)" />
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
                  <View style={[weedRowStyles.wlRow, row(rtl), n === 0 && weedRowStyles.firstRow, { minHeight: 58 * z }]}>
                    <Animated.View
                      style={[
                        weedRowStyles.wlBadge,
                        { backgroundColor: c.amber },
                        !reduceMotion && { animationName: popIn, animationDuration: "380ms", animationDelay: 80, animationTimingFunction: css.pop, animationFillMode: "both" },
                      ]}
                    >
                      <Text style={[weedRowStyles.badgeText, { color: c.kInk }]}>{n + 1}</Text>
                    </Animated.View>
                    <Text style={[styles.rowText, start(rtl), { color: white, fontSize: 18 * z }]}>{weedName(weeds[n]?.label ?? null, lang, t)}</Text>
                  </View>
                </Animated.View>
              ))}
            </View>
            {error ? <ErrorNote message={errorText(error, t)} color={white} onRetry={scan} /> : (
              <>
                <RunningSquad dark />
                <WaitTips color="rgba(255,255,255,0.8)" />
              </>
            )}
          </Verdict>
        ) : (
          <Verdict tone="soil" fill rise={noScan}>
            <Animated.View style={!noScan && !reduceMotion ? { animationName: fadeIn2, animationDuration: "380ms", animationTimingFunction: "ease-out" } : undefined}>
              <BigName color={white} min={38} vw={11} max={46}>
                {weeds.length ? weedCount(t, weeds.length, "pullOut") : t("noWeeds")}
              </BigName>
              <Meta color={white}>{weeds.length ? t("pullSub") : t("noWeedsSub")}</Meta>
            </Animated.View>
            <WeedList weeds={weeds} hi={hi} onPick={(i) => setHi((h) => (h === i ? null : i))} />
            <About notes={notes} otherNotes={otherNotes} hasImpact={weeds.some((w) => !!w.impact)} />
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  liveList: { marginTop: 10 },
  rowText: { flex: 1, fontFamily: body[400] },
  actions: { gap: 10, marginTop: "auto", paddingTop: 24 },
});
