import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RoverIcon } from "@/components/icons";
import { Bar, BackButton, Spacer } from "@/components/ui/Bar";
import { Btn } from "@/components/ui/Button";
import { disease, fill, weedCount } from "@/i18n/format";
import { ApiError, linkRover, requestRoverCapture, roverOverview, roverRequestStatus, type ApiErrorKind } from "@/lib/api";
import { dayLabel } from "@/lib/dates";
import { errorText } from "@/lib/errors";
import { buzz } from "@/lib/haptics";
import { route } from "@/lib/nav";
import type { CaptureSummary, RoverOverview } from "@/lib/types";
import { body, display, em, useTheme } from "@/theme";
import { row, start } from "@/theme/rtl";

/** How often the screen refreshes the rover status and the list. */
const REFRESH_MS = 4000;

type Job = { requestId: string | null; phase: "asking" | "taking" | "checking" | "failed"; captureId: string | null };

const busy = (s: CaptureSummary["weed"]["status"]) => s === "uploaded" || s === "analysing";

/**
 * CropSager (step 1): the rover's status, a Take photos button and the photos it sent, newest first.
 * Not in step 1: driving along the rows, stop-and-shoot and reports. They get their own section
 * where the "Coming next" note is.
 */
export default function Rover() {
  const { c, t, rtl, z } = useTheme();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<RoverOverview | null>(null);
  const [error, setError] = useState<ApiErrorKind | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  // The list refresh runs on a timer; it reads the current job through this ref.
  const jobRef = useRef<Job | null>(null);
  useEffect(() => {
    jobRef.current = job;
  }, [job]);

  const refresh = useCallback(async () => {
    try {
      const next = await roverOverview();
      setData(next);
      setError(null);
      // The photos from our request are in and checked: done.
      const j = jobRef.current;
      if (j?.phase === "checking" && next.linked) {
        const cap = next.captures.find((x) => x.id === j.captureId);
        if (cap && !busy(cap.weed.status) && !busy(cap.leaf.status)) {
          setJob(null);
          buzz([12, 40, 20]);
        }
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.kind : "server");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const id = setInterval(refresh, REFRESH_MS);
      return () => clearInterval(id);
    }, [refresh]),
  );

  // Follow our Take photos request: picked up by the rover, then its photos uploaded.
  useEffect(() => {
    if (!job?.requestId || (job.phase !== "asking" && job.phase !== "taking")) return;
    const id = setInterval(async () => {
      try {
        const r = await roverRequestStatus(job.requestId!);
        if (r.status === "taken") setJob((j) => (j && j.phase === "asking" ? { ...j, phase: "taking" } : j));
        else if (r.status === "done") {
          setJob((j) => (j ? { ...j, phase: "checking", captureId: r.captureId } : j));
          refresh();
        } else if (r.status === "failed") setJob((j) => (j ? { ...j, phase: "failed" } : j));
      } catch {
        // The list refresh shows connection problems.
      }
    }, 1000);
    return () => clearInterval(id);
  }, [job?.requestId, job?.phase, refresh]);

  const take = async () => {
    buzz(10);
    setJob({ requestId: null, phase: "asking", captureId: null });
    try {
      const r = await requestRoverCapture();
      setJob({ requestId: r.id, phase: r.status === "taken" ? "taking" : "asking", captureId: null });
    } catch (e) {
      setJob(null);
      setError(e instanceof ApiError ? e.kind : "server");
      refresh();
    }
  };

  const linked = data?.linked ? data : null;
  const online = !!linked?.rover.online;
  const working = !!job && job.phase !== "failed";
  const progress: Record<Job["phase"], string> = {
    asking: t("roverAsking"),
    taking: t("roverTaking"),
    checking: t("roverChecking"),
    failed: t("roverTakeFailed"),
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <Bar>
        <BackButton onPress={() => router.back()} />
        <Spacer />
      </Bar>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingHorizontal: 20 * z, paddingBottom: insets.bottom + 24 }]}>
        <View style={[row(rtl), styles.head]}>
          <RoverIcon size={30 * z} color={c.frond} />
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={[styles.h1, start(rtl), { color: c.ink, fontSize: 28 * z, letterSpacing: em(-0.02, 28 * z) }]}>
              {t("cropsager")}
            </Text>
            <Text style={[styles.sub, start(rtl), { color: c.muted, fontSize: 16 * z }]}>{t("cropsagerSub")}</Text>
          </View>
        </View>

        {!data && !error && <ActivityIndicator color={c.frond} style={{ marginTop: 40 }} />}
        {error && !data && <Text style={[styles.note, start(rtl), { color: c.ink, fontSize: 16 * z }]}>{errorText(error, t)}</Text>}
        {data && !data.linked && <LinkCard onLinked={refresh} />}

        {linked && (
          <>
            <Status overview={linked} />
            <Btn
              variant="amber"
              label={t("takePhotos")}
              onPress={take}
              disabled={!online || working}
              minHeight={76}
              fontSize={22}
              style={{ marginTop: 16 * z }}
            />
            <View accessibilityLiveRegion="polite" style={[row(rtl), styles.progress]}>
              {working && <ActivityIndicator color={c.frond} />}
              <Text style={[styles.note, start(rtl), { color: job?.phase === "failed" ? c.ink : c.muted, fontSize: 16 * z, flex: 1 }]}>
                {job ? progress[job.phase] : !online ? t("roverOfflineHint") : error ? errorText(error, t) : ""}
              </Text>
            </View>

            {/* Step 2+: driving, stop-and-shoot and reports go here. */}
            <Text style={[styles.coming, start(rtl), { color: c.muted, borderColor: c.line, fontSize: 14 * z }]}>{t("roverComing")}</Text>

            <Text style={[styles.h2, start(rtl), { color: c.ink, fontSize: 20 * z }]}>{t("roverCaptures")}</Text>
            {linked.captures.length === 0 ? (
              <Text style={[styles.note, start(rtl), { color: c.muted, fontSize: 16 * z }]}>{t("roverNoCaptures")}</Text>
            ) : (
              linked.captures.map((cap) => <CaptureRow key={cap.id} cap={cap} fresh={cap.id === job?.captureId} />)
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** "Last seen 2 min ago". */
function seenText(t: (k: "roverJustNow" | "roverMinAgo" | "roverHoursAgo" | "roverNeverSeen") => string, lastSeen: number | null) {
  if (!lastSeen) return t("roverNeverSeen");
  const min = Math.floor((Date.now() - lastSeen) / 60_000);
  if (min < 1) return t("roverJustNow");
  if (min < 60) return fill(t("roverMinAgo"), { n: min });
  return fill(t("roverHoursAgo"), { n: Math.floor(min / 60) });
}

function Status({ overview }: { overview: Extract<RoverOverview, { linked: true }> }) {
  const { c, t, rtl, z } = useTheme();
  const { online, lastSeen, cameras } = overview.rover;
  // One line per camera while online: connected, not working, or not connected (not set up on the car yet).
  const camLines = online && cameras
    ? (["weed", "leaf"] as const).map((k) => {
        const cam = t(k === "weed" ? "weedCam" : "leafCam");
        const info = cameras[k];
        if (info.configured === false) return { k, text: fill(t("camNotConnected"), { cam }), ok: false, calm: true };
        return { k, text: fill(t(info.ok ? "camOk" : "camNotWorking"), { cam }), ok: info.ok, calm: false };
      })
    : [];
  return (
    <View style={[styles.card, { backgroundColor: c.film }]} accessibilityLiveRegion="polite">
      <View style={[row(rtl), styles.statusRow]}>
        <View style={[styles.dot, { backgroundColor: online ? c.frond : c.muted }]} />
        <Text style={[styles.status, { color: c.ink, fontSize: 19 * z }]}>{online ? t("roverOnline") : t("roverOffline")}</Text>
        <Text style={[styles.seen, start(rtl), { color: c.muted, fontSize: 15 * z }]}>{fill(t("roverSeen"), { t: seenText(t, lastSeen) })}</Text>
      </View>
      {camLines.map((l) => (
        <View key={l.k} style={[row(rtl), styles.camRow]}>
          <View style={[styles.camDot, { backgroundColor: l.ok ? c.frond : l.calm ? c.muted : c.amber }]} />
          <Text style={[styles.warn, start(rtl), { color: l.calm ? c.muted : c.ink, fontSize: 15 * z }]}>{l.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** One capture in the list: when, from where, and what each camera found. */
function CaptureRow({ cap, fresh }: { cap: CaptureSummary; fresh: boolean }) {
  const { c, t, rtl, z, lang } = useTheme();
  const when = `${dayLabel(cap.ts, lang, t("today"))} ${new Date(cap.ts).toLocaleTimeString(lang === "ar" ? "ar-AE" : "en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  // missing with no error: that camera is not set up on the car (a calm "Not connected").
  const statusText = (s: CaptureSummary["weed"]["status"], err: string | null) =>
    s === "missing" ? (err ? t("statusMissing") : t("notConnected")) : s === "failed" ? t("statusFailed") : s === "done" ? "" : s === "analysing" ? t("statusChecking") : t("statusWaiting");
  const weed = cap.weed.status === "done" && cap.weed.result ? (cap.weed.result.weeds.length ? weedCount(t, cap.weed.result.weeds.length, "nWeeds") : t("noWeeds")) : statusText(cap.weed.status, cap.weed.error);
  const leaf =
    cap.leaf.status === "done" && cap.leaf.result
      ? cap.leaf.result.recognized
        ? disease(lang, cap.leaf.result.diseaseId)
        : t("leafNotKnown")
      : statusText(cap.leaf.status, cap.leaf.error);
  return (
    <Pressable
      onPress={() => router.push(route(`/rover/${cap.id}`))}
      accessibilityRole="button"
      accessibilityLabel={`${when}. ${t("weedCam")}: ${weed}. ${t("leafCam")}: ${leaf}`}
      style={({ pressed }) => [styles.capture, { backgroundColor: c.film, borderColor: fresh ? c.amber : "transparent", opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={[row(rtl), styles.capHead]}>
        <Text style={[styles.capWhen, start(rtl), { color: c.ink, fontSize: 17 * z }]}>{when}</Text>
        <Text style={[styles.capSource, { color: c.muted, fontSize: 14 * z }]}>{cap.source === "app" ? t("roverFromApp") : t("roverFromCar")}</Text>
      </View>
      <Text style={[styles.capLine, start(rtl), { color: c.ink, fontSize: 16 * z }]}>
        {t("weedCam")}: <Text style={{ fontFamily: body[600] }}>{weed}</Text>
      </Text>
      <Text style={[styles.capLine, start(rtl), { color: c.ink, fontSize: 16 * z }]}>
        {t("leafCam")}: <Text style={{ fontFamily: body[600] }}>{leaf}</Text>
      </Text>
    </Pressable>
  );
}

/** Not linked yet: type the code the rover prints (python -m rover.pair). */
function LinkCard({ onLinked }: { onLinked: () => void }) {
  const { c, t, rtl, z } = useTheme();
  const [code, setCode] = useState("");
  const [bad, setBad] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const link = async () => {
    setSending(true);
    setBad(null);
    try {
      await linkRover(code);
      buzz([12, 40, 20]);
      onLinked();
    } catch (e) {
      const kind = e instanceof ApiError ? e.kind : "server";
      setBad(kind === "bad_code" ? t("roverLinkBad") : errorText(kind, t));
    } finally {
      setSending(false);
    }
  };
  return (
    <View style={[styles.card, { backgroundColor: c.film }]}>
      <Text style={[styles.h2, start(rtl), { color: c.ink, fontSize: 20 * z, marginTop: 0 }]}>{t("roverLinkTitle")}</Text>
      <Text style={[styles.note, start(rtl), { color: c.muted, fontSize: 15 * z }]}>{t("roverLinkSub")}</Text>
      <TextInput
        value={code}
        onChangeText={(v) => setCode(v.toUpperCase())}
        placeholder={t("roverLinkPlaceholder")}
        placeholderTextColor={c.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        accessibilityLabel={t("roverLinkPlaceholder")}
        onSubmitEditing={link}
        style={[styles.input, { minHeight: 56 * z, fontSize: 22 * z, color: c.ink, backgroundColor: c.paper, borderColor: c.line }]}
      />
      {bad && <Text style={[styles.warn, start(rtl), { color: c.ink, fontSize: 15 * z }]}>{bad}</Text>}
      <Btn variant="dark" label={t("roverLinkBtn")} onPress={link} disabled={sending || code.replace(/[^A-Z0-9]/g, "").length < 8} style={{ marginTop: 12 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  head: { alignItems: "center", gap: 12, marginBottom: 16 },
  h1: { fontFamily: display[800] },
  h2: { fontFamily: display[800], marginTop: 24, marginBottom: 10 },
  sub: { fontFamily: body[400], marginTop: 2 },
  card: { borderRadius: 20, padding: 16 },
  statusRow: { alignItems: "center", gap: 10, flexWrap: "wrap" },
  dot: { width: 14, height: 14, borderRadius: 7 },
  status: { fontFamily: body[600] },
  seen: { fontFamily: body[400], flex: 1 },
  warn: { fontFamily: body[600], flexShrink: 1 },
  camRow: { alignItems: "center", gap: 8, marginTop: 8 },
  camDot: { width: 9, height: 9, borderRadius: 5 },
  progress: { alignItems: "center", gap: 10, minHeight: 44, marginTop: 8 },
  note: { fontFamily: body[400], lineHeight: 22 },
  coming: { fontFamily: body[400], borderWidth: 1, borderStyle: "dashed", borderRadius: 14, padding: 12, marginTop: 8 },
  capture: { borderRadius: 18, padding: 14, marginBottom: 10, borderWidth: 2 },
  capHead: { alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 6 },
  capWhen: { fontFamily: body[600], flex: 1 },
  capSource: { fontFamily: body[400] },
  capLine: { fontFamily: body[400], lineHeight: 23 },
  input: { borderRadius: 16, borderWidth: 2, paddingHorizontal: 16, fontFamily: display[800], textAlign: "center", letterSpacing: 3, marginTop: 12 },
});
