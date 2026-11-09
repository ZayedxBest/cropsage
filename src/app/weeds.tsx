import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScanLayer } from "@/components/scan/ScanLayer";
import { RunningSquad, WaitTips } from "@/components/scan/RunningSquad";
import { WaitBar } from "@/components/scan/WaitBar";
import { ScanPhoto } from "@/components/scan/ScanPhoto";
import { BigName, Meta, Verdict } from "@/components/scan/Verdict";
import { Bar, BackButton, Chip, Spacer } from "@/components/ui/Bar";
import { Btn } from "@/components/ui/Button";
import { buzz } from "@/lib/haptics";
import { ErrorNote } from "@/components/scan/ErrorNote";
import { WEEDS, type WeedId } from "@/i18n/catalog";
import type { StringKey } from "@/i18n";
import { fill, weedCount } from "@/i18n/format";
import { impactText } from "@/i18n/weedImpact";
import { ApiError, findWeeds, type ApiErrorKind } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { goHome } from "@/lib/nav";
import { photoForScan } from "@/lib/photo";
import { saveCheck } from "@/lib/sync";
import type { Weed, WeedNote } from "@/lib/types";
import { speak } from "@/lib/speech";
import { useChecks } from "@/state/checks";
import { toast, useSession } from "@/state/session";
import { body, display, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";

const D = 1900;
const T0 = 180;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const boxIn = { from: { opacity: 0, transform: [{ scale: 1.35 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const badge = { from: { transform: [{ scale: 0 }] }, to: { transform: [{ scale: 1 }] } };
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
  const [overlayShown, setOverlayShown] = useState(false);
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
    setOverlayShown(false);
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
        <ScanPhoto kind="field" height={H} uri={saved ? (saved.photoUri ?? saved.photoUrl) : undefined}>
          {overlay && (
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { opacity: overlayShown ? 1 : 0, transitionProperty: "opacity", transitionDuration: 420 * m, transitionTimingFunction: "ease-out" },
              ]}
            >
              <Image source={{ uri: overlay }} style={StyleSheet.absoluteFill} contentFit="cover" onLoad={() => setOverlayShown(true)} onError={() => setOverlay(null)} />
            </Animated.View>
          )}
          {weeds.map((w, i) => {
            const on = hi === i;
            const dim = hi !== null && !on;
            return (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={[
                  styles.box,
                  { left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%`, borderColor: c.amber, borderWidth: on ? 6 : 4 },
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
            <View style={styles.wList}>
              {weeds.map((w, i) => (
                <WeedRow
                  key={i}
                  n={i + 1}
                  weed={w}
                  name={weedName(w.label, lang, t)}
                  first={i === 0}
                  on={hi === i}
                  onPress={() => setHi((h) => (h === i ? null : i))}
                />
              ))}
            </View>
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

/** A weed's name from the catalog; the design's placeholder for the mock and older checks. */
function weedName(label: WeedId | null, lang: "en" | "ar", t: (k: "weedName") => string) {
  return label && label in WEEDS ? WEEDS[label][lang] : t("weedName");
}

/** Under the name: the growth stage, then the impact sentence and its source (English marked until translated). */
function WeedDetails({ weed }: { weed: Weed }) {
  const { t, rtl, z, lang } = useTheme();
  if (!weed.label || weed.stage === undefined) return null;
  const stage = t(`stage_${weed.stage ?? "Uncertain"}` as StringKey);
  const impact = weed.impact ? impactText(weed.label, weed.stage ?? "Uncertain", weed.impact.en, lang) : null;
  const text = { color: "rgba(255,255,255,0.78)", fontSize: 15 * z, lineHeight: 21 * z };
  return (
    <View style={styles.details}>
      <Text style={[styles.detail, start(rtl), text, { fontFamily: body[600] }]}>{stage}</Text>
      {impact && weed.impact && (
        <Text style={[styles.detail, start(rtl), text]}>
          {/* An English sentence inside Arabic text: give it its own direction so it reads left to right. */}
          <Text style={!impact.translated ? { writingDirection: "ltr" } : undefined}>{impact.text}</Text>
          {!impact.translated && ` ${t("notTranslated")}`} {fill(t("sourceX"), { x: weed.impact.source })}
        </Text>
      )}
    </View>
  );
}

/** "About this result": the weed service's warnings, never hidden. */
function About({ notes, otherNotes, hasImpact }: { notes: WeedNote[]; otherNotes: string[]; hasImpact: boolean }) {
  const { t, rtl, z, lang } = useTheme();
  // The service always sends the impact note; it only means something when a weed has an impact sentence.
  const shown = notes.filter((n) => n !== "impact_unreviewed" || hasImpact);
  if (!shown.length && !otherNotes.length) return null;
  const key: Record<WeedNote, StringKey> = { no_weeds_never: "aboutNoWeeds", impact_unreviewed: "aboutImpact" };
  const lines = [
    ...shown.map((n) => t(key[n])),
    // Warnings we have no wording for yet come in English.
    ...otherNotes.map((o) => (lang === "en" ? o : `${o} ${t("notTranslated")}`)),
  ];
  const text = { color: "rgba(255,255,255,0.72)", fontSize: 14 * z, lineHeight: 20 * z };
  return (
    <View style={styles.about} accessibilityRole="summary">
      <Text style={[start(rtl), text, { fontFamily: body[600], color: "rgba(255,255,255,0.88)" }]}>{t("aboutResult")}</Text>
      {lines.map((l, i) => (
        <Text key={i} style={[start(rtl), text, { fontFamily: body[400] }]}>
          {l}
        </Text>
      ))}
    </View>
  );
}

/** `.w-list button`: tap to highlight that weed on the photo. */
function WeedRow({ n, weed, name, first, on, onPress }: { n: number; weed: Weed; name: string; first: boolean; on: boolean; onPress: () => void }) {
  const { c, t, rtl, z } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={weed.label ? `${t("showWeed")} ${n}, ${name}` : `${t("showWeed")} ${n}`}
    >
      <View style={[styles.wlRow, row(rtl), first && styles.firstRow, { minHeight: 58 * z }, weed.label && weed.stage !== undefined && styles.tallRow]}>
        <View style={[styles.wlBadge, { backgroundColor: c.amber }]}>
          <Text style={[styles.badgeText, { color: c.kInk }]}>{n}</Text>
        </View>
        <View style={styles.rowBody}>
          <Text style={[styles.rowName, start(rtl), { color: on ? c.amber : c.kWhite, fontSize: 18 * z, fontFamily: on ? body[600] : body[400] }]}>
            {name}
          </Text>
          <WeedDetails weed={weed} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  box: { position: "absolute", borderRadius: 12 },
  badge: { position: "absolute", top: -20, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: display[800], fontSize: 16 },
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
  rowBody: { flex: 1 },
  rowName: { fontFamily: body[400] },
  // a row with a stage and impact under the name: badge at the top, not centred on the paragraph
  tallRow: { alignItems: "flex-start", paddingTop: 12 },
  details: { gap: 4, paddingTop: 4, paddingBottom: 12 },
  detail: { fontFamily: body[400] },
  about: { gap: 4, marginTop: 18 },
  actions: { gap: 10, marginTop: "auto", paddingTop: 24 },
});
