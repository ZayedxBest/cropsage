import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { Agent, AGENT_IDLE, DEBATE, type AgentState } from "@/components/debate/Agent";
import { BellIcon } from "@/components/icons";
import { LeafPhoto } from "@/components/photos";
import { Sparks } from "@/components/Sparks";
import { Bar, BackButton, Spacer } from "@/components/ui/Bar";
import { Btn, keySkin } from "@/components/ui/Button";
import { buzz } from "@/lib/haptics";
import { roundSays } from "@/components/debate/says";
import { ErrorNote } from "@/components/scan/ErrorNote";
import { disease } from "@/i18n/format";
import type { ApiErrorKind } from "@/lib/api";
import { startDebate, useDebate } from "@/lib/debateRun";
import { errorText } from "@/lib/errors";
import { goHome, route } from "@/lib/nav";
import type { ExpertId } from "@/lib/types";
import { toast, useSession } from "@/state/session";
import { useSettings } from "@/state/settings";
import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center, row, start } from "@/theme/rtl";

const PHASES = ["ph1", "ph2", "ph3"] as const;
const CONVERGE = ["M50 0 C 50 34 150 26 150 60", "M150 0 L 150 60", "M250 0 C 250 34 150 26 150 60"];

/** `checking()`: the three experts answer alone, talk it over, and agree. Then green floods into the result. */
export default function Checking() {
  const { c, t, lang, rtl, z, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const notify = useSettings((s) => s.notify);
  const photo = useSession((s) => s.photo);

  const [ag, setAg] = useState<AgentState[]>(() => DEBATE.map(() => AGENT_IDLE));
  const [step, setStep] = useState(0);
  const [lines, setLines] = useState(false);
  const [judge, setJudge] = useState(false);
  const [judgeBurst, setJudgeBurst] = useState(0);
  const [reveal, setReveal] = useState<{ x: number; y: number; s: number } | null>(null);
  const [failed, setFailed] = useState<ApiErrorKind | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mainRef = useRef<View>(null);
  const judgeRef = useRef<View>(null);

  const opinions = useDebate((s) => s.opinions);
  const verdict = useDebate((s) => s.verdict);
  const r1 = roundSays(opinions, 1, lang);
  const r2 = roundSays(opinions, 2, lang, verdict?.diseaseId);
  const changed = (id: ExpertId) => opinions.some((o) => o.expert === id && o.round === 2 && o.changed);

  /**
   * The design's timeline, but each round waits for the experts' real answers. The design's timings
   * are the minimum, so fast answers still play out at the design's pace.
   */
  useEffect(() => {
    let live = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const unsubs: (() => void)[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => live && fn(), ms));
    const sleep = (ms: number) => new Promise<void>((r) => timers.push(setTimeout(r, Math.max(0, ms))));
    const set = (i: number, patch: Partial<AgentState> | ((a: AgentState) => Partial<AgentState>)) =>
      setAg((all) => all.map((a, j) => (j === i ? { ...a, ...(typeof patch === "function" ? patch(a) : patch) } : a)));
    const hop = (i: number) => set(i, (a) => ({ hop: a.hop + 1 }));
    const phase = (n: number) => {
      setStep(n);
      buzz(6);
    };
    type S = ReturnType<typeof useDebate.getState>;
    /** Resolves when the debate reaches `ready`; rejects with the error kind if it fails. */
    const until = (ready: (s: S) => boolean) =>
      new Promise<void>((resolve, reject) => {
        const check = (s: S) => {
          if (s.status === "error") reject(s.error ?? "server");
          else if (ready(s)) resolve();
          else return false;
          return true;
        };
        if (check(useDebate.getState())) return;
        const unsub = useDebate.subscribe((s) => {
          if (check(s)) unsub();
        });
        unsubs.push(unsub);
      });
    const answered = (round: 1 | 2) => (s: S) => {
      const done = s.opinions.filter((o) => o.round === round).length + s.failed.filter((f) => f.round === round).length;
      // Round 2 only has the experts that made it through round 1.
      const expected = round === 1 ? 3 : 3 - s.failed.filter((f) => f.round === 1).length;
      return done >= expected;
    };
    const has = (id: ExpertId, round: 1 | 2) => useDebate.getState().opinions.some((o) => o.expert === id && o.round === round);
    const didChange = (id: ExpertId) => useDebate.getState().opinions.some((o) => o.expert === id && o.round === 2 && o.changed);

    (async () => {
      // intro
      [0, 1, 2].forEach((i) => at(250 + i * 150, () => (set(i, { in: true }), buzz(5))));
      // round 1: each on its own (design: answers from 2300ms, 330ms apart)
      at(800, () => phase(1));
      [0, 1, 2].forEach((i) => at(950 + i * 120, () => set(i, { typing: true })));
      await Promise.all([sleep(2300), until(answered(1))]);
      for (const [i, a] of DEBATE.entries()) {
        if (!live) return;
        if (has(a.id, 1)) {
          set(i, { r1: true, typing: false });
          hop(i);
          buzz(8);
        } else set(i, { typing: false });
        await sleep(330);
      }
      // round 2: talking it over (design: 1400ms after the first answer, then 1600ms of typing)
      await sleep(1400 - 330 * 3);
      if (!live) return;
      phase(2);
      DEBATE.forEach((a, i) => at(150 + i * 100, () => has(a.id, 1) && set(i, { typing: true, r1: false })));
      await Promise.all([sleep(1600), until(answered(2))]);
      // Those who kept their answer speak first; whoever changed their mind flips last.
      const order = [...DEBATE.entries()].sort(([, a], [, b]) => Number(didChange(a.id)) - Number(didChange(b.id)));
      for (const [i, a] of order) {
        if (!live) return;
        if (!has(a.id, 2)) {
          set(i, { typing: false });
          continue;
        }
        if (didChange(a.id)) {
          await sleep(80);
          set(i, (s) => ({ r2: true, flipped: true, typing: false, burst: s.burst + 1 }));
          hop(i);
          at(500, () => hop(i));
          buzz([10, 30, 16]);
        } else {
          set(i, { r2: true, typing: false });
          hop(i);
          buzz(8);
        }
        await sleep(260);
      }
      // judge (design: phase 3 a second after the last answer, card 850ms later)
      await sleep(1000);
      if (!live) return;
      phase(3);
      await sleep(200);
      setLines(true);
      await Promise.all([sleep(650), until((s) => s.status === "done")]);
      if (!live) return;
      setJudge(true);
      setJudgeBurst((n) => n + 1);
      [0, 1, 2].forEach((i) => at(i * 70, () => hop(i)));
      buzz([16, 40, 26]);
      await sleep(1150);
      if (!live) return;
      // flood into the result
      const m = mainRef.current;
      const j = judgeRef.current;
      if (!m || !j) {
        router.replace(route("/second"));
        return;
      }
      m.measureInWindow((mx, my, mw, mh) => {
        j.measureInWindow((jx, jy, jw, jh) => {
          const x = jx + jw / 2 - mx;
          const y = jy + jh / 2 - my;
          const far = Math.hypot(Math.max(x, mw - x), Math.max(y, mh - y));
          setReveal({ x, y, s: far / 30 + 1 });
          at(reduceMotion ? 100 : 760, () => router.replace(route("/second")));
        });
      });
    })().catch((kind: ApiErrorKind) => {
      if (!live) return;
      setAg((all) => all.map((a) => ({ ...a, typing: false })));
      setFailed(kind);
    });

    return () => {
      live = false;
      timers.forEach(clearTimeout);
      unsubs.forEach((u) => u());
    };
    // The debate plays once per attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const retry = () => {
    const { photoB64, first } = useSession.getState();
    if (!photoB64 || !first) {
      router.back();
      return;
    }
    setFailed(null);
    setAg(DEBATE.map(() => AGENT_IDLE));
    setStep(0);
    setLines(false);
    setJudge(false);
    startDebate(photoB64, first);
    setAttempt((n) => n + 1);
  };

  const onNotify = () => {
    // The debate keeps running; the home banner turns to "ready" when it finishes.
    useSession.getState().setPending(useDebate.getState().status === "done" ? "ready" : "waiting");
    goHome();
    toast(t("notifyToast"));
  };

  const m = reduceMotion ? 0 : 1;

  return (
    <View
      ref={mainRef}
      style={[
        styles.main,
        { paddingTop: insets.top, backgroundColor: c.film, experimental_backgroundImage: `linear-gradient(180deg, ${c.paper} 0%, ${c.film} 38%)` },
      ]}
    >
      <Bar style={{ zIndex: 4 }}>
        <BackButton surface="paper" onPress={() => router.back()} />
        <Spacer />
      </Bar>

      <View style={[styles.head, row(rtl)]}>
        <View style={[styles.mini, { width: 64 * z, height: 64 * z }]}>
          {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <LeafPhoto />}
        </View>
        <View style={styles.headText}>
          <Text
            accessibilityRole="header"
            style={[styles.h1, start(rtl), { color: c.ink, fontSize: 26 * z, lineHeight: 26 * z * 1.1, letterSpacing: em(-0.02, 26 * z) }]}
          >
            {t("checking")}
          </Text>
          <Text style={[styles.headP, start(rtl), { color: c.muted, fontSize: 15 * z }]}>{t("chkSub")}</Text>
        </View>
      </View>

      <View style={styles.arena}>
        <View
          style={[styles.phase, row(rtl), { minHeight: 24 * z }]}
          accessibilityRole="progressbar"
          accessibilityLabel={t("checking")}
          accessibilityValue={{ min: 0, max: 3, now: step, text: step ? t(PHASES[step - 1]) : t("checking") }}
        >
          <View style={[styles.dots, row(rtl)]}>
            {[0, 1, 2].map((i) => (
              <Animated.View
                key={i}
                style={[
                  styles.phDot,
                  {
                    width: i === step - 1 ? 24 : 8,
                    backgroundColor: i < step ? c.frond : c.line,
                    transitionProperty: ["width", "backgroundColor"],
                    transitionDuration: [320 * m, 320 * m],
                    transitionTimingFunction: [css.ease, "ease-out"],
                  },
                ]}
              />
            ))}
          </View>
          <Caption text={step ? t(PHASES[step - 1]) : " "} />
        </View>

        <View style={[styles.squad, row(rtl)]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {DEBATE.map((a, i) => (
            <Agent key={a.kind} agent={a} state={ag[i]} r1={r1[a.id]} r2={r2[a.id]} changed={changed(a.id)} size={112} />
          ))}
        </View>

        {/* .converge: three lines drawn down into the judge card */}
        <View style={styles.converge} pointerEvents="none">
          {CONVERGE.map((d, i) => (
            <Animated.View
              key={d}
              style={[
                styles.lineClip,
                {
                  height: lines ? 46 : 0,
                  transitionProperty: "height",
                  transitionDuration: 520 * m,
                  transitionDelay: i * 80 * m,
                  transitionTimingFunction: css.ease,
                },
              ]}
            >
              <Svg width={Math.min(width, 440)} height={46} viewBox="0 0 300 60" preserveAspectRatio="none" style={styles.lineSvg}>
                <Path d={d} fill="none" stroke={c.frond} strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </Svg>
            </Animated.View>
          ))}
        </View>

        <View style={styles.judgeWrap}>
          <View ref={judgeRef} collapsable={false}>
            <Animated.View
              style={[
                styles.judge,
                keySkin(c.frondHi, c.frond, c.frondDeep, 0.2),
                {
                  opacity: judge ? 1 : 0,
                  transform: [{ scale: judge ? 1 : 0.55 }],
                  transitionProperty: ["opacity", "transform"],
                  transitionDuration: [200 * m, 460 * m],
                  transitionTimingFunction: ["ease-out", css.pop],
                },
              ]}
            >
              <Text style={[styles.judgeSmall, center(rtl), { fontSize: 13 * z }]}>{t("final")}</Text>
              <Text style={[styles.judgeStrong, center(rtl), { fontSize: 25 * z, letterSpacing: em(-0.02, 25 * z) }]}>{verdict ? disease(lang, verdict.diseaseId) : ""}</Text>
            </Animated.View>
          </View>
          <Sparks burst={judgeBurst} />
        </View>
      </View>

      <View style={[styles.bottom, { paddingBottom: 28 + insets.bottom }]}>
        {failed ? (
          <ErrorNote message={errorText(failed, t)} color={c.ink} onRetry={retry} />
        ) : (
          notify && <Btn variant="dark" label={t("notify")} icon={<BellIcon size={24 * z} color="#fff" />} onPress={onNotify} />
        )}
      </View>

      {reveal && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.reveal,
            { left: reveal.x - 30, top: reveal.y - 30, backgroundColor: c.frond },
            {
              animationName: { from: { transform: [{ scale: 0 }] }, to: { transform: [{ scale: reveal.s }] } },
              animationDuration: reduceMotion ? 1 : 720,
              animationTimingFunction: css.iris,
              animationFillMode: "forwards",
            },
          ]}
        />
      )}
    </View>
  );
}

/** `.phase b`: fades up and out, swaps text after 170ms, fades back in. */
function Caption({ text }: { text: string }) {
  const { c, rtl, z, reduceMotion } = useTheme();
  const [shown, setShown] = useState(text);
  const swap = !reduceMotion && text !== shown;
  useEffect(() => {
    if (reduceMotion || text === shown) return;
    const id = setTimeout(() => setShown(text), 170);
    return () => clearTimeout(id);
  }, [text, shown, reduceMotion]);
  const m = reduceMotion ? 0 : 1;
  return (
    <Animated.Text
      style={[
        styles.caption,
        center(rtl),
        { color: c.ink, fontSize: 16 * z },
        {
          opacity: swap ? 0 : 1,
          transform: [{ translateY: swap ? -6 : 0 }],
          transitionProperty: ["opacity", "transform"],
          transitionDuration: [160 * m, 200 * m],
          transitionTimingFunction: ["ease-out", css.ease],
        },
      ]}
    >
      {reduceMotion ? text : shown}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1, overflow: "hidden" },
  head: { alignItems: "center", gap: 14, paddingTop: 4, paddingHorizontal: 22 },
  mini: { borderRadius: 18, overflow: "hidden", flexShrink: 0 },
  headText: { flex: 1, minWidth: 0 },
  h1: { fontFamily: display[800] },
  headP: { fontFamily: body[400], marginTop: 4 },
  arena: { flex: 1, justifyContent: "center", paddingBottom: 8 },
  phase: { alignItems: "center", justifyContent: "center", gap: 10, marginHorizontal: 20 },
  dots: { gap: 5 },
  phDot: { height: 8, borderRadius: 4 },
  caption: { fontFamily: body[600] },
  squad: { gap: 6, marginTop: 14 },
  converge: { height: 46, marginTop: 6 },
  lineClip: { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
  lineSvg: { position: "absolute", top: 0, left: 0, right: 0 },
  judgeWrap: { minHeight: 70, alignSelf: "center", position: "relative", zIndex: 3 },
  judge: { borderRadius: 24, paddingVertical: 10, paddingHorizontal: 28, alignItems: "center" },
  judgeSmall: { fontFamily: body[400], color: "#fff", opacity: 0.88 },
  judgeStrong: { fontFamily: display[800], color: "#fff" },
  bottom: { zIndex: 5, marginTop: "auto", paddingTop: 20, paddingHorizontal: 20 },
  reveal: { position: "absolute", zIndex: 9, width: 60, height: 60, borderRadius: 30 },
});
