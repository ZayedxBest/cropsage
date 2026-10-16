import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import type { StringKey } from "@/i18n";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center, row } from "@/theme/rtl";
import { Expert, type ExpertKind } from "../Expert";
import { ChevIcon } from "../icons";
import { Sparks } from "../Sparks";

/** Bubble colour: "early" is the green `.v-early`, "late" the amber `.v-late`. */
export type Answer = "early" | "late";

/** What an expert says in a round: the one-word disease label and its colour. */
export type Say = { label: string; tone: Answer };

/** The squad in the design's order, with the design's model placeholders. */
export const DEBATE: { id: "sprout" | "hat" | "leaf"; kind: ExpertKind; name: StringKey; model: string }[] = [
  { id: "sprout", kind: "sprout", name: "nmA", model: "[VLM 1]" },
  { id: "hat", kind: "hat", name: "nmB", model: "[VLM 2]" },
  { id: "leaf", kind: "leaf", name: "nmC", model: "[VLM 3]" },
];

export type AgentState = { in: boolean; typing: boolean; r1: boolean; r2: boolean; flipped: boolean; hop: number; burst: number };
export const AGENT_IDLE: AgentState = { in: false, typing: false, r1: false, r2: false, flipped: false, hop: 0, burst: 0 };

// @keyframes hop / shadowHop / typing / flipIn
const hop = {
  "0%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "25%": { transform: [{ translateY: 2 }, { scaleX: 1.06 }, { scaleY: 0.9 }] },
  "55%": { transform: [{ translateY: -20 }, { scaleX: 0.96 }, { scaleY: 1.06 }] },
  "80%": { transform: [{ translateY: 0 }, { scaleX: 1.04 }, { scaleY: 0.95 }] },
  "100%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
};
const shadowHop = {
  "0%": { transform: [{ scale: 1 }], opacity: 1 },
  "55%": { transform: [{ scale: 0.6 }], opacity: 0.5 },
  "100%": { transform: [{ scale: 1 }], opacity: 1 },
};
const typing = {
  "0%": { transform: [{ translateY: 0 }], opacity: 0.45 },
  "30%": { transform: [{ translateY: -5 }], opacity: 1 },
  "60%": { transform: [{ translateY: 0 }], opacity: 0.45 },
  "100%": { transform: [{ translateY: 0 }], opacity: 0.45 },
};
const flipIn = {
  from: { transform: [{ perspective: 300 }, { rotateY: "-90deg" }] },
  to: { transform: [{ perspective: 300 }, { rotateY: "0deg" }] },
};

/** Answer colours (`.v-early` green, `.v-late` amber). */
export function useAnswerColors() {
  const { c } = useTheme();
  return (a: Answer) => (a === "early" ? { bg: c.frond, fg: c.kWhite } : { bg: c.amber, fg: c.kInk });
}

type Props = {
  agent: (typeof DEBATE)[number];
  state: AgentState;
  r1: Say | null;
  r2: Say | null;
  /** Changed its answer between rounds: flip, sparks and "Changed its mind". */
  changed: boolean;
  size?: number;
};

/** `agentHTML()`: one expert on stage with speech bubbles, a name, and the answer trail. */
export function Agent({ agent, state, r1, r2, changed, size = 112 }: Props) {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const colors = useAnswerColors();
  const changer = changed;
  const m = reduceMotion ? 0 : 1;
  const c1 = colors(r1?.tone ?? "early");
  const c2 = colors(r2?.tone ?? "early");

  return (
    <Animated.View
      style={[
        styles.agent,
        {
          opacity: state.in ? 1 : 0,
          transform: state.in ? [{ scale: 1 }, { translateY: 0 }] : [{ scale: 0.5 }, { translateY: 14 }],
          transitionProperty: ["transform", "opacity"],
          transitionDuration: [560 * m, 200 * m],
          transitionTimingFunction: [css.pop, "ease-out"],
        },
      ]}
    >
      {/* speech bubbles stacked in the same spot above the head */}
      <View style={styles.bubbles} pointerEvents="none">
        <Bubble show={state.r1 && !!r1} bg={c1.bg}>
          <Text style={[styles.bubText, { color: c1.fg }]}>{r1?.label}</Text>
        </Bubble>
        <Bubble show={state.typing} bg={c.film}>
          <View style={styles.dots}>
            {[0, 150, 300].map((d) => (
              <Animated.View
                key={d}
                style={[
                  styles.dot,
                  { backgroundColor: c.ink },
                  !reduceMotion && {
                    animationName: typing,
                    animationDuration: "900ms",
                    animationTimingFunction: "ease-in-out",
                    animationIterationCount: "infinite",
                    animationDelay: d,
                  },
                ]}
              />
            ))}
          </View>
        </Bubble>
        <Bubble show={state.r2 && !!r2} bg={c2.bg} flip={changer && state.flipped && state.r2}>
          <Text style={[styles.bubText, { color: c2.fg }]}>{r2?.label}</Text>
        </Bubble>
      </View>

      <View style={{ width: size * z, height: size * z, alignSelf: "center" }}>
        <Animated.View
          key={`h${state.hop}`}
          style={[
            styles.hopper,
            state.hop > 0 && !reduceMotion && { animationName: hop, animationDuration: "480ms", animationTimingFunction: css.pop },
          ]}
        >
          <Expert kind={agent.kind} size={size * z} />
        </Animated.View>
        <Animated.View
          key={`s${state.hop}`}
          style={[
            styles.shadow,
            state.hop > 0 && !reduceMotion && { animationName: shadowHop, animationDuration: "480ms", animationTimingFunction: css.pop },
          ]}
        />
        {changer && <Sparks burst={state.burst} />}
      </View>

      <Text style={[styles.name, center(rtl), { color: c.muted, fontSize: 13 * z }]}>
        <Text style={[styles.nameB, { color: c.ink, fontSize: 15 * z }]}>{t(agent.name)}</Text>
        {"\n"}
        {agent.model}
      </Text>

      <Animated.View
        style={[
          styles.trail,
          row(rtl),
          {
            opacity: state.r2 && r1 && r2 ? 1 : 0,
            transform: [{ translateY: state.r2 ? 0 : 4 }],
            transitionProperty: ["opacity", "transform"],
            transitionDuration: [260 * m, 300 * m],
            transitionTimingFunction: ["ease-out", css.ease],
          },
        ]}
      >
        <View style={[styles.tchip, { backgroundColor: c1.bg }]} />
        <ChevIcon size={12} w={3} color={c.muted} flip={rtl} />
        <View style={[styles.tchip, { backgroundColor: c2.bg }]} />
      </Animated.View>

      {changer && (
        <Animated.Text
          style={[
            styles.mind,
            center(rtl),
            { color: c.ink, fontSize: 12 * z },
            {
              opacity: state.flipped && state.r2 ? 1 : 0,
              transform: [{ scale: state.flipped && state.r2 ? 1 : 0.6 }],
              transitionProperty: ["opacity", "transform"],
              transitionDuration: [200 * m, 420 * m],
              transitionTimingFunction: ["ease-out", css.pop],
            },
          ]}
        >
          {t("changedMind")}
        </Animated.Text>
      )}
    </Animated.View>
  );
}

function Bubble({ show, bg, flip, children }: { show: boolean; bg: string; flip?: boolean; children: React.ReactNode }) {
  const { reduceMotion } = useTheme();
  const m = reduceMotion ? 0 : 1;
  return (
    <Animated.View
      style={[
        styles.bubWrap,
        {
          opacity: show ? 1 : 0,
          transform: show ? [{ translateY: 0 }, { scale: 1 }] : [{ translateY: 10 }, { scale: 0.4 }],
          transitionProperty: ["transform", "opacity"],
          transitionDuration: [400 * m, 160 * m],
          transitionTimingFunction: [css.pop, "ease-out"],
        },
      ]}
    >
      <Animated.View
        key={flip ? "flip" : "plain"}
        style={flip && !reduceMotion ? { animationName: flipIn, animationDuration: "640ms", animationTimingFunction: css.bounce } : undefined}
      >
        <View style={[styles.bub, { backgroundColor: bg }]}>
          {children}
          <View style={[styles.tail, { backgroundColor: bg }]} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  agent: { flex: 1, paddingTop: 50, alignItems: "center" },
  bubbles: { position: "absolute", top: 0, left: -20, right: -20, height: 36, alignItems: "center" },
  bubWrap: { position: "absolute", top: 0, transformOrigin: "50% 100%" },
  bub: { minWidth: 74, height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 5 },
  bubText: { fontFamily: body[700], fontSize: 15 },
  tail: { position: "absolute", bottom: -5, alignSelf: "center", width: 12, height: 12, borderRadius: 2, transform: [{ rotate: "45deg" }], zIndex: -1 },
  dots: { flexDirection: "row", gap: 5, alignItems: "center" },
  dot: { width: 7, height: 7, borderRadius: 3.5, opacity: 0.45 },
  hopper: { zIndex: 1, transformOrigin: "50% 100%" },
  shadow: {
    position: "absolute",
    left: "50%",
    bottom: -2,
    width: 60,
    height: 8,
    marginLeft: -30,
    borderRadius: 30,
    backgroundColor: "rgba(0,0,0,0.14)",
  },
  name: { fontFamily: body[400], marginTop: 8 },
  nameB: { fontFamily: body[600] },
  trail: { alignItems: "center", justifyContent: "center", gap: 6, marginTop: 6 },
  tchip: { width: 14, height: 14, borderRadius: 7 },
  mind: { fontFamily: body[700], marginTop: 4 },
});
