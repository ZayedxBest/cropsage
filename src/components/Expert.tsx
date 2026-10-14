import Animated from "react-native-reanimated";
import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";

import { useTheme } from "@/theme";

export type ExpertKind = "sprout" | "hat" | "leaf";

/** The squad in the design's order, with each expert's name key. */
export const SQUAD = [
  { kind: "sprout", name: "nmA", model: "[VLM 1]" },
  { kind: "hat", name: "nmB", model: "[VLM 2]" },
  { kind: "leaf", name: "nmC", model: "[VLM 3]" },
] as const;

const O = "#1D150E";
const W = 3.5;
const BODY: Record<ExpertKind, string> = { sprout: "#C5E39A", hat: "#F6D29A", leaf: "#F9BFA6" };
/** Bob phase offset per expert (--bd). */
const BOB_DELAY: Record<ExpertKind, `${number}s`> = { sprout: "0s", hat: "-0.8s", leaf: "-1.6s" };

const bob = { "0%": { transform: [{ translateY: 0 }] }, "50%": { transform: [{ translateY: -3 }] }, "100%": { transform: [{ translateY: 0 }] } };

type Props = {
  kind: ExpertKind;
  size?: number;
  /** Gentle idle bob (`.char` animation). Off where the design sets `animation:none`. */
  bobbing?: boolean;
};

/** The three little agronomists: thick outline, flat fill, happy closed eyes. */
export function Expert({ kind, size = 96, bobbing = true }: Props) {
  const { reduceMotion } = useTheme();
  const animate = bobbing && !reduceMotion;
  return (
    <Animated.View
      style={[
        { width: size, height: size },
        animate && {
          animationName: bob,
          animationDuration: "2.6s",
          animationTimingFunction: "ease-in-out",
          animationIterationCount: "infinite",
          animationDelay: BOB_DELAY[kind],
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Base body={BODY[kind]} />
        <Face kind={kind} />
        <Top kind={kind} />
        <Hand kind={kind} body={BODY[kind]} />
      </Svg>
    </Animated.View>
  );
}

function Base({ body }: { body: string }) {
  return (
    <>
      <Ellipse cx={40} cy={93} rx={7.5} ry={5} fill={body} stroke={O} strokeWidth={W} />
      <Ellipse cx={60} cy={93} rx={7.5} ry={5} fill={body} stroke={O} strokeWidth={W} />
      <Path
        d="M50 34 C 70 34 82 46 82 64 C 82 82 68 92 50 92 C 32 92 18 82 18 64 C 18 46 30 34 50 34 Z"
        fill={body}
        stroke={O}
        strokeWidth={W}
      />
      <Path d="M72 48 C 79 56 80 72 72 84 C 71 72 72 60 72 48 Z" fill="#000" opacity={0.07} />
      <Ellipse cx={33} cy={72} rx={5.5} ry={3.2} fill="#EE8E7E" opacity={0.6} />
      <Ellipse cx={67} cy={72} rx={5.5} ry={3.2} fill="#EE8E7E" opacity={0.6} />
    </>
  );
}

function HappyEyes() {
  return (
    <>
      <Path d="M35 64 q5 -6 10 0" fill="none" stroke={O} strokeWidth={3.2} strokeLinecap="round" />
      <Path d="M55 64 q5 -6 10 0" fill="none" stroke={O} strokeWidth={3.2} strokeLinecap="round" />
    </>
  );
}

const Smile = ({ y = 72 }: { y?: number }) => (
  <Path d={`M45 ${y} q5 5 10 0`} fill="none" stroke={O} strokeWidth={3} strokeLinecap="round" />
);

function Face({ kind }: { kind: ExpertKind }) {
  if (kind === "hat") {
    return (
      <>
        <HappyEyes />
        <Path d="M45 71 q5 8 10 0 Z" fill="#8A3A2A" stroke={O} strokeWidth={2.8} strokeLinejoin="round" />
      </>
    );
  }
  if (kind === "leaf") {
    return (
      <>
        <Circle cx={41} cy={63} r={7.5} fill="#fff" fillOpacity={0.45} stroke={O} strokeWidth={3} />
        <Circle cx={59} cy={63} r={7.5} fill="#fff" fillOpacity={0.45} stroke={O} strokeWidth={3} />
        <Path d="M48.5 63 h3" stroke={O} strokeWidth={3} strokeLinecap="round" />
        <Path d="M37.5 64.5 q3.5 -4 7 0" fill="none" stroke={O} strokeWidth={2.8} strokeLinecap="round" />
        <Path d="M55.5 64.5 q3.5 -4 7 0" fill="none" stroke={O} strokeWidth={2.8} strokeLinecap="round" />
        <Smile y={74} />
      </>
    );
  }
  return (
    <>
      <HappyEyes />
      <Smile />
    </>
  );
}

function Top({ kind }: { kind: ExpertKind }) {
  if (kind === "sprout") {
    return (
      <>
        <Path d="M50 35 C 50 29 51 25 50 19" fill="none" stroke={O} strokeWidth={3.2} strokeLinecap="round" />
        <Path d="M50 22 C 43 11 31 13 31 19 C 37 24 45 25 50 22 Z" fill="#6FAE45" stroke={O} strokeWidth={3} strokeLinejoin="round" />
        <Path d="M50 20 C 57 9 70 11 70 17 C 64 22 55 23 50 20 Z" fill="#8CC062" stroke={O} strokeWidth={3} strokeLinejoin="round" />
      </>
    );
  }
  if (kind === "hat") {
    return (
      <>
        <Path d="M35 41 C 34 23 66 23 65 41 Z" fill="#E9A23B" stroke={O} strokeWidth={W} strokeLinejoin="round" />
        <Path d="M36 36 C 45 38.5 55 38.5 64 36" fill="none" stroke="#8A4B1A" strokeWidth={4} />
        <Ellipse cx={50} cy={42} rx={33} ry={7.5} fill="#F2B65A" stroke={O} strokeWidth={W} />
      </>
    );
  }
  return (
    <>
      <Path d="M28 42 C 32 22 62 16 74 32 C 64 40 44 44 28 42 Z" fill="#4E8A32" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <Path d="M33 40 C 44 34.5 58 31 71 33" fill="none" stroke="#8CC062" strokeWidth={2.5} strokeLinecap="round" />
      <Path d="M74 32 l6 -5" stroke={O} strokeWidth={3} strokeLinecap="round" />
    </>
  );
}

function Hand({ kind, body }: { kind: ExpertKind; body: string }) {
  if (kind === "sprout") {
    return (
      <>
        <Path d="M85 83 L 93 92" stroke={O} strokeWidth={6} strokeLinecap="round" />
        <Circle cx={80} cy={77} r={9} fill="#DDF1F7" stroke={O} strokeWidth={W} />
        <Path d="M76 73 q3 -3 6 -2" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
        <Ellipse cx={73} cy={84} rx={5} ry={4} fill={body} stroke={O} strokeWidth={3} />
      </>
    );
  }
  if (kind === "hat") {
    return (
      <>
        <Rect x={5} y={63} width={19} height={25} rx={3} fill="#FFFFFF" stroke={O} strokeWidth={3} />
        <Rect x={10} y={60} width={9} height={5} rx={1.5} fill="#8A6B45" stroke={O} strokeWidth={2.4} />
        <Path d="M9 71 H20 M9 76 H20 M9 81 H16" stroke="#9AA59D" strokeWidth={2} strokeLinecap="round" />
        <Ellipse cx={25} cy={83} rx={5} ry={4} fill={body} stroke={O} strokeWidth={3} />
      </>
    );
  }
  return (
    <>
      <Path d="M78 70 C 92 65 97 78 92 87 C 82 89 75 81 78 70 Z" fill="#6FAE45" stroke={O} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M80.5 73 L 90.5 85" stroke="#3F6B2A" strokeWidth={2} strokeLinecap="round" />
      <Ellipse cx={77} cy={84} rx={5} ry={4} fill={body} stroke={O} strokeWidth={3} />
    </>
  );
}
