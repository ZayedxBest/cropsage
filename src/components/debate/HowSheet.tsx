import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedProps, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

import { disease, fill, answerKey, answerName } from "@/i18n/format";
import { buzz } from "@/lib/haptics";
import type { FirstAnswer, Opinion, Verdict } from "@/lib/types";
import { body, display, em, useTheme } from "@/theme";
import { css, ease } from "@/theme/motion";
import { row, start } from "@/theme/rtl";
import { Expert } from "../Expert";
import { Btn, keySkin } from "../ui/Button";
import { Sheet, SheetTitle } from "../ui/Sheet";
import { DEBATE, useAnswerColors, type Answer } from "./Agent";

const fadeIn2 = { from: { opacity: 0, transform: [{ translateY: 6 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };
const popIn = { from: { opacity: 0, transform: [{ scale: 0.55 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };

const C = 213.6; // gauge circumference (r=34)
/** Ring offset for a 0–10 score (55.5 at the design's 7.4). */
const offsetFor = (score: number) => C * (1 - Math.min(10, Math.max(0, score)) / 10);

/** nd(): each block fades in 70ms after the one before, starting at 190ms. */
const nd = (n: number) => 120 + 70 * n;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = { visible: boolean; onClose: () => void; first: FirstAnswer | null; opinions: Opinion[]; verdict: Verdict };

/** `sheets.how()`: the full debate: summary gauge, both rounds of messages, the judge's decision. */
export function HowSheet({ visible, onClose, first, opinions, verdict }: Props) {
  const { c, t, lang } = useTheme();
  const inRound = (round: 1 | 2) => DEBATE.flatMap((a) => opinions.filter((o) => o.expert === a.id && o.round === round));
  const r1 = inRound(1);
  const r2 = inRound(2);
  // Messages fade in one after another; the sequence carries on across both rounds.
  let n = 4;
  const r2Note = first?.recognized ? fill(t("r2NoteX"), { x: lower(disease(lang, first.diseaseId), lang) }) : "";

  return (
    <Sheet visible={visible} onClose={onClose}>
      <SheetTitle style={{ marginBottom: 14 }}>{t("howTitle")}</SheetTitle>
      <FadeIn delay={nd(1)}>
        <Summary verdict={verdict} />
      </FadeIn>

      <Round title={t("r1Title")} note={t("r1Note")} d1={nd(2)} d2={nd(3)}>
        {r1.map((o) => (
          <Msg key={`1${o.expert}`} opinion={o} tone={answerKey(o) === answerKey(verdict) ? "early" : "late"} delay={nd(n++)} />
        ))}
      </Round>
      <Round title={t("r2Title")} note={r2Note} d1={nd(n++)} d2={nd(n++)}>
        {r2.map((o) => (
          <Msg key={`2${o.expert}`} opinion={o} tone={answerKey(o) === answerKey(verdict) ? "early" : "late"} delay={nd(n++)} />
        ))}
      </Round>

      <FadeIn delay={nd(n++)}>
        <View style={[styles.note, keySkin(c.frondHi, c.frond, c.frondDeep, 0, false, 0)]}>
          <H3 color="#fff">{t("judgeTitle")}</H3>
          <P color="#fff" style={{ marginTop: 6 }}>
            {verdict.decision}
          </P>
        </View>
      </FadeIn>
      <FadeIn delay={nd(n++)}>
        <Text style={[styles.fineAi, { color: c.muted }]}>{t("fineAI")}</Text>
      </FadeIn>
      <Btn variant="frond" label={t("close")} onPress={onClose} style={{ marginTop: 8 }} />
    </Sheet>
  );
}

/** English disease names read in lower case mid-sentence ("Changed to early blight"). */
const lower = (s: string, lang: "en" | "ar") => (lang === "en" ? s.toLowerCase() : s);

function FadeIn({ delay, children }: { delay: number; children: ReactNode }) {
  const { reduceMotion } = useTheme();
  return (
    <Animated.View
      style={
        reduceMotion
          ? undefined
          : { animationName: fadeIn2, animationDuration: "380ms", animationDelay: delay, animationTimingFunction: "ease-out", animationFillMode: "both" }
      }
    >
      {children}
    </Animated.View>
  );
}

function H3({ children, color }: { children: ReactNode; color?: string }) {
  const { c, rtl, z } = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.h3, start(rtl), { color: color ?? c.ink, fontSize: 18 * z }]}>
      {children}
    </Text>
  );
}

function P({ children, color, style }: { children: ReactNode; color?: string; style?: object }) {
  const { c, rtl, z } = useTheme();
  return <Text style={[styles.p, start(rtl), { color: color ?? c.ink, fontSize: 16 * z, lineHeight: 16 * z * 1.45 }, style]}>{children}</Text>;
}

function Round({ title, note, d1, d2, children }: { title: string; note: string; d1: number; d2: number; children: ReactNode }) {
  const { c, rtl, z } = useTheme();
  return (
    <View style={styles.round}>
      <FadeIn delay={d1}>
        <H3>{title}</H3>
      </FadeIn>
      <FadeIn delay={d2}>
        <Text style={[styles.rNote, start(rtl), { color: c.muted, fontSize: 14 * z }]}>{note}</Text>
      </FadeIn>
      {children}
    </View>
  );
}

/** `.sum`: the score gauge filling to the agreement score while the number counts up. */
function Summary({ verdict }: { verdict: Verdict }) {
  const { c, t, lang, rtl, z, reduceMotion } = useTheme();
  const score = Math.round(verdict.score * 10) / 10;
  const target = offsetFor(score);
  const off = useSharedValue(reduceMotion ? target : C);
  const [num, setNum] = useState(reduceMotion ? score.toFixed(1) : "0.0");

  useEffect(() => {
    if (reduceMotion) return;
    off.value = withDelay(260, withTiming(target, { duration: 900, easing: ease.ease }));
    let raf = 0;
    const start = setTimeout(() => {
      const t0 = Date.now();
      const step = () => {
        const k = Math.min(1, (Date.now() - t0) / 900);
        const e = 1 - Math.pow(1 - k, 3);
        setNum((score * e).toFixed(1));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      buzz(6);
    }, 260);
    return () => {
      clearTimeout(start);
      cancelAnimationFrame(raf);
    };
  }, [reduceMotion, off, score, target]);

  const ring = useAnimatedProps(() => ({ strokeDashoffset: off.value }));

  return (
    <View style={[styles.sum, row(rtl), { backgroundColor: c.frondSoft }]}>
      <View style={[styles.gauge, { width: 76 * z, height: 76 * z }]}>
        <Svg width="100%" height="100%" viewBox="0 0 80 80" style={{ transform: [{ rotate: "-90deg" }] }}>
          <Circle cx={40} cy={40} r={34} fill="none" stroke={c.line} strokeWidth={8} />
          <AnimatedCircle
            cx={40}
            cy={40}
            r={34}
            fill="none"
            stroke={c.frond}
            strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray={C}
            animatedProps={ring}
          />
        </Svg>
        <Text style={[styles.gnum, { color: c.ink, fontSize: 20 * z }]}>{num}</Text>
      </View>
      <View style={styles.sumText}>
        <Text style={[styles.small, start(rtl), { color: c.muted, fontSize: 14 * z }]}>{t("final")}</Text>
        <Text style={[styles.sumAns, start(rtl), { color: c.ink, fontSize: 26 * z, lineHeight: 26 * z * 1.1, letterSpacing: em(-0.02, 26 * z) }]}>
          {answerName(lang, verdict)}
        </Text>
        <Text style={[styles.small, start(rtl), { color: c.muted, fontSize: 14 * z, marginTop: 4 }]}>
          {`${fill(t("agreeN"), { a: verdict.agree, b: verdict.voters })}. ${t("score")}: ${score.toFixed(1)} / 10`}
        </Text>
      </View>
    </View>
  );
}

/** `.msg`: one expert's message in a round. */
function Msg({ opinion, tone, delay }: { opinion: Opinion; tone: Answer; delay: number }) {
  const { c, t, lang, rtl, z, reduceMotion } = useTheme();
  const colors = useAnswerColors()(tone);
  const m = DEBATE.find((a) => a.id === opinion.expert)!;
  const changed = opinion.changed;
  return (
    <FadeIn delay={delay}>
      <View style={[styles.msg, row(rtl)]}>
        <View style={styles.av}>
          <Expert kind={m.kind} size={46} bobbing={false} />
        </View>
        <View
          style={[
            styles.body,
            { backgroundColor: c.film },
            rtl
              ? { borderTopLeftRadius: 18, borderTopRightRadius: 6 }
              : { borderTopLeftRadius: 6, borderTopRightRadius: 18 },
          ]}
        >
          <View style={[styles.head, row(rtl)]}>
            <Text style={[styles.name, { color: c.ink, fontSize: 16 * z }]}>{t(m.name)}</Text>
            <Text style={[styles.small, { color: c.muted, fontSize: 13 * z }]}>{m.model}</Text>
            <View style={[styles.ans, rtl ? { marginRight: "auto" } : { marginLeft: "auto" }, { backgroundColor: colors.bg }]}>
              <Text style={[styles.ansText, { color: colors.fg, fontSize: 13 * z }]}>{answerName(lang, opinion, true)}</Text>
            </View>
          </View>
          <P style={{ marginTop: 4 }}>{opinion.message}</P>
          {changed && (
            <Animated.View
              style={[
                styles.chg,
                rtl ? { alignSelf: "flex-end" } : { alignSelf: "flex-start" },
                { backgroundColor: c.frond },
                !reduceMotion && { animationName: popIn, animationDuration: "420ms", animationDelay: 1500, animationTimingFunction: css.pop, animationFillMode: "both" },
              ]}
            >
              <Text style={[styles.chgText, { fontSize: 13 * z }]}>{fill(t("changedToX"), { x: lower(answerName(lang, opinion), lang) })}</Text>
            </Animated.View>
          )}
        </View>
      </View>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  sum: { alignItems: "center", gap: 16, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22, marginBottom: 6 },
  gauge: { position: "relative", flexShrink: 0 },
  gnum: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, textAlign: "center", textAlignVertical: "center", fontFamily: display[800], fontVariant: ["tabular-nums"], lineHeight: 76 },
  sumText: { flex: 1 },
  sumAns: { fontFamily: display[800] },
  small: { fontFamily: body[400] },
  round: { marginTop: 22 },
  h3: { fontFamily: display[700] },
  rNote: { fontFamily: body[400], marginTop: 2, marginBottom: 12 },
  p: { fontFamily: body[400] },
  msg: { gap: 10, alignItems: "flex-start", marginBottom: 12 },
  av: { width: 46, height: 46, marginTop: 2, flexShrink: 0 },
  body: { flex: 1, minWidth: 0, borderRadius: 18, paddingTop: 10, paddingHorizontal: 14, paddingBottom: 12 },
  head: { alignItems: "center", gap: 8, flexWrap: "wrap" },
  name: { fontFamily: body[600] },
  ans: { paddingVertical: 3, paddingHorizontal: 10, borderRadius: 12 },
  ansText: { fontFamily: body[700] },
  chg: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12 },
  chgText: { fontFamily: body[700], color: "#fff" },
  note: { marginTop: 20, padding: 16, borderRadius: 20 },
  fineAi: { fontFamily: body[400], fontSize: 14, textAlign: "center", marginTop: 14, marginBottom: 4 },
});
