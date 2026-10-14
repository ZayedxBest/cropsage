import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedProps, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

import type { StringKey } from "@/i18n";
import { buzz } from "@/lib/haptics";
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
const SCORE_OFFSET = 55.5; // 7.4 / 10

/** nd(): each block fades in 70ms after the one before, starting at 190ms. */
const nd = (n: number) => 120 + 70 * n;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** `sheets.how()`: the full debate: summary gauge, both rounds of messages, the judge's decision. */
export function HowSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c, t } = useTheme();

  return (
    <Sheet visible={visible} onClose={onClose}>
      <SheetTitle style={{ marginBottom: 14 }}>{t("howTitle")}</SheetTitle>
      <FadeIn delay={nd(1)}>
        <Summary />
      </FadeIn>

      <Round title={t("r1Title")} note={t("r1Note")} d1={nd(2)} d2={nd(3)}>
        <Msg i={0} text="m1a" ans="early" delay={nd(4)} />
        <Msg i={1} text="m1b" ans="early" delay={nd(5)} />
        <Msg i={2} text="m1c" ans="late" delay={nd(6)} />
      </Round>
      <Round title={t("r2Title")} note={t("r2Note")} d1={nd(7)} d2={nd(8)}>
        <Msg i={0} text="m2a" ans="early" delay={nd(9)} />
        <Msg i={1} text="m2b" ans="early" delay={nd(10)} />
        <Msg i={2} text="m2c" ans="early" changed delay={nd(11)} />
      </Round>

      <FadeIn delay={nd(12)}>
        <View style={[styles.note, keySkin(c.frondHi, c.frond, c.frondDeep, 0, false, 0)]}>
          <H3 color="#fff">{t("judgeTitle")}</H3>
          <P color="#fff" style={{ marginTop: 6 }}>
            {t("judgeText")}
          </P>
        </View>
      </FadeIn>
      <FadeIn delay={nd(13)}>
        <Text style={[styles.fineAi, { color: c.muted }]}>{t("fineAI")}</Text>
      </FadeIn>
      <Btn variant="frond" label={t("close")} onPress={onClose} style={{ marginTop: 8 }} />
    </Sheet>
  );
}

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

/** `.sum`: the score gauge filling to 7.4 while the number counts up. */
function Summary() {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const off = useSharedValue(reduceMotion ? SCORE_OFFSET : C);
  const [num, setNum] = useState(reduceMotion ? "7.4" : "0.0");

  useEffect(() => {
    if (reduceMotion) return;
    off.value = withDelay(260, withTiming(SCORE_OFFSET, { duration: 900, easing: ease.ease }));
    let raf = 0;
    const start = setTimeout(() => {
      const t0 = Date.now();
      const step = () => {
        const k = Math.min(1, (Date.now() - t0) / 900);
        const e = 1 - Math.pow(1 - k, 3);
        setNum((7.4 * e).toFixed(1));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      buzz(6);
    }, 260);
    return () => {
      clearTimeout(start);
      cancelAnimationFrame(raf);
    };
  }, [reduceMotion, off]);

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
          {t("early")}
        </Text>
        <Text style={[styles.small, start(rtl), { color: c.muted, fontSize: 14 * z, marginTop: 4 }]}>
          {`${t("agree3")}. ${t("score")}: 7.4 / 10`}
        </Text>
      </View>
    </View>
  );
}

/** `.msg`: one expert's message in a round. */
function Msg({ i, text, ans, changed, delay }: { i: number; text: StringKey; ans: Answer; changed?: boolean; delay: number }) {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const colors = useAnswerColors()(ans);
  const m = DEBATE[i];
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
              <Text style={[styles.ansText, { color: colors.fg, fontSize: 13 * z }]}>{t(ans === "early" ? "shortEarly" : "shortLate")}</Text>
            </View>
          </View>
          <P style={{ marginTop: 4 }}>{t(text)}</P>
          {changed && (
            <Animated.View
              style={[
                styles.chg,
                rtl ? { alignSelf: "flex-end" } : { alignSelf: "flex-start" },
                { backgroundColor: c.frond },
                !reduceMotion && { animationName: popIn, animationDuration: "420ms", animationDelay: 1500, animationTimingFunction: css.pop, animationFillMode: "both" },
              ]}
            >
              <Text style={[styles.chgText, { fontSize: 13 * z }]}>{t("changedTo")}</Text>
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
