import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LeafAnswer } from "@/components/scan/LeafAnswer";
import { ScanPhoto } from "@/components/scan/ScanPhoto";
import { BigName, Meta, Verdict } from "@/components/scan/Verdict";
import { Bar, BackButton, Spacer } from "@/components/ui/Bar";
import { About, WeedBoxes, WeedList, WeedOverlay } from "@/components/weeds/WeedResult";
import { fill, weedCount } from "@/i18n/format";
import { ApiError, roverCapture, type ApiErrorKind } from "@/lib/api";
import { dayLabel } from "@/lib/dates";
import { startDebate } from "@/lib/debateRun";
import { errorText } from "@/lib/errors";
import { buzz } from "@/lib/haptics";
import { route } from "@/lib/nav";
import { photoFromUrl } from "@/lib/photo";
import type { CaptureDetail, CapturePhotoStatus } from "@/lib/types";
import { toast, useSession } from "@/state/session";
import { body, display, useTheme } from "@/theme";
import { start } from "@/theme/rtl";

const busy = (s: CapturePhotoStatus) => s === "uploaded" || s === "analysing";

/** One CropSager capture: the weed camera's photo and result, then the leaf camera's. */
export default function RoverCapture() {
  const { c, t, rtl, z, lang } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cap, setCap] = useState<CaptureDetail | null>(null);
  const [error, setError] = useState<ApiErrorKind | null>(null);
  const [hi, setHi] = useState<number | null>(null);
  const [overlayFailed, setOverlayFailed] = useState(false);
  const pending = !cap || busy(cap.weed.status) || busy(cap.leaf.status);

  // Load, and keep loading every 3 s while a photo is still being checked.
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const next = await roverCapture(id);
        if (live) {
          setCap(next);
          setError(null);
        }
      } catch (e) {
        if (live) setError(e instanceof ApiError ? e.kind : "server");
      }
    };
    load();
    if (!pending) return () => void (live = false);
    const timer = setInterval(load, 3000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, pending]);

  const W = Math.min(width, 440);
  const H = (W * 3) / 4;

  const secondOpinion = async () => {
    if (!cap?.leaf.photoUrl || !cap.leaf.result) return;
    const first = cap.leaf.result;
    try {
      const b64 = await photoFromUrl(cap.leaf.photoUrl);
      useSession.setState({ mode: "leaf", photo: cap.leaf.photoUrl, photoB64: b64, first, overlayId: null });
      startDebate(b64, first);
      router.push(route("/checking"));
    } catch {
      buzz(20);
      toast(t("errOffline"));
    }
  };

  const when = cap
    ? `${dayLabel(cap.ts, lang, t("today"))} ${new Date(cap.ts).toLocaleTimeString(lang === "ar" ? "ar-AE" : "en-GB", { hour: "2-digit", minute: "2-digit" })}`
    : "";
  const weeds = cap?.weed.result?.weeds ?? [];

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <Bar>
        <BackButton onPress={() => router.back()} />
        <Spacer />
      </Bar>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        {!cap && !error && <ActivityIndicator color={c.frond} style={{ marginTop: 40 }} />}
        {!cap && error && <Text style={[styles.note, start(rtl), { color: c.ink, fontSize: 16 * z, padding: 20 }]}>{errorText(error, t)}</Text>}
        {cap && (
          <>
            <Text accessibilityRole="header" style={[styles.when, start(rtl), { color: c.ink, fontSize: 22 * z }]}>
              {when}
            </Text>
            <Text style={[styles.note, start(rtl), styles.pad, { color: c.muted, fontSize: 15 * z }]}>
              {cap.source === "app" ? t("roverFromApp") : t("roverFromCar")}
            </Text>

            {/* Weed camera */}
            <Section title={t("weedCam")} />
            {cap.weed.photoUrl ? (
              <ScanPhoto kind="field" height={H} uri={cap.weed.photoUrl}>
                {cap.weed.overlayUrl && !overlayFailed && <WeedOverlay uri={cap.weed.overlayUrl} onError={() => setOverlayFailed(true)} />}
                {cap.weed.status === "done" && <WeedBoxes weeds={weeds} seen={weeds.map(() => true)} popped={weeds.map(() => false)} hi={hi} />}
              </ScanPhoto>
            ) : null}
            {cap.weed.status === "done" && cap.weed.result ? (
              <Verdict tone="soil">
                <BigName color={c.kWhite} min={30} vw={9} max={40}>
                  {weeds.length ? weedCount(t, weeds.length, "pullOut") : t("noWeeds")}
                </BigName>
                <Meta color={c.kWhite}>{weeds.length ? t("pullSub") : t("noWeedsSub")}</Meta>
                <WeedList weeds={weeds} hi={hi} onPick={(i) => setHi((h) => (h === i ? null : i))} />
                <About notes={cap.weed.result.notes} otherNotes={cap.weed.result.otherNotes} hasImpact={weeds.some((w) => !!w.impact)} />
              </Verdict>
            ) : (
              <PartStatus role="weed" status={cap.weed.status} error={cap.weed.error} />
            )}

            {/* Leaf camera */}
            <Section title={t("leafCam")} />
            {cap.leaf.photoUrl ? <ScanPhoto kind="leaf" height={H} uri={cap.leaf.photoUrl} /> : null}
            {cap.leaf.status === "done" && cap.leaf.result ? (
              <LeafAnswer answer={cap.leaf.result} onSecond={secondOpinion} bottomInset={0} fill={false} rise={false} />
            ) : (
              <PartStatus role="leaf" status={cap.leaf.status} error={cap.leaf.error} />
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ title }: { title: string }) {
  const { c, rtl, z } = useTheme();
  return <Text style={[styles.section, start(rtl), { color: c.ink, fontSize: 20 * z }]}>{title}</Text>;
}

/**
 * A photo that is still being checked, failed, or never came. Missing with no error means that camera
 * is not set up on the car yet (today: the leaf camera): a calm note, not an error.
 */
function PartStatus({ role, status, error }: { role: "weed" | "leaf"; status: CapturePhotoStatus; error: string | null }) {
  const { c, t, rtl, z } = useTheme();
  if (status === "missing" && !error) {
    return (
      <View style={[styles.part, { backgroundColor: c.film }]}>
        <Text style={[styles.partText, start(rtl), { color: c.ink, fontSize: 17 * z }]}>{fill(t("camNotConnected"), { cam: t(role === "weed" ? "weedCam" : "leafCam") })}</Text>
        <Text style={[styles.note, start(rtl), { color: c.muted, fontSize: 15 * z }]}>{t("camNotConnectedSub")}</Text>
      </View>
    );
  }
  const text = status === "missing" ? t("statusMissing") : status === "failed" ? t("statusFailed") : status === "analysing" ? t("statusChecking") : t("statusWaiting");
  return (
    <View style={[styles.part, { backgroundColor: c.film }]} accessibilityLiveRegion="polite">
      {busy(status) && <ActivityIndicator color={c.frond} />}
      <Text style={[styles.partText, start(rtl), { color: c.ink, fontSize: 17 * z }]}>{text}</Text>
      {/* The rover's or server's short reason (English, technical): for whoever looks after the rover. */}
      {error && !busy(status) && <Text style={[styles.note, start(rtl), { color: c.muted, fontSize: 14 * z, writingDirection: "ltr" }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  pad: { paddingHorizontal: 20 },
  when: { fontFamily: display[800], paddingHorizontal: 20 },
  section: { fontFamily: display[800], paddingHorizontal: 20, marginTop: 24, marginBottom: 10 },
  note: { fontFamily: body[400], lineHeight: 21 },
  part: { marginHorizontal: 20, borderRadius: 18, padding: 16, gap: 8, alignItems: "flex-start" },
  partText: { fontFamily: body[600] },
});
