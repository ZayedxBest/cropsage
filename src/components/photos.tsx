import { useEffect, type ReactNode } from "react";
import Animated, { useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

import { useTheme } from "@/theme";
import { ease } from "@/theme/motion";

// Stand-in photos and home lens art from design/cropsage-v2.html.

const SPOTS: [number, number, number, number, number][] = [
  [150, 236, 12, 8, 20], [175, 140, 9, 7, -30], [228, 196, 15, 10, 10], [262, 95, 8, 6, 40],
  [108, 243, 7, 5, 0], [196, 222, 10, 7, -15], [305, 110, 6, 5, 30],
];

/** `leafSVG()`: a tomato leaf with blight spots. `rings` says which amber found-spot rings show (one per spot). */
export function LeafPhoto({ rings }: { rings?: boolean[] }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
      <Rect width={400} height={300} fill="#2F4A26" />
      <Rect y={215} width={400} height={85} fill="#263F1F" />
      <Path d="M50 262 C 80 120 220 34 362 50 C 344 178 226 268 50 262 Z" fill="#6E9E3A" stroke="#4C7526" strokeWidth={3} />
      <Path d="M50 262 C 160 196 262 122 362 50" stroke="#B3CF73" strokeWidth={4} fill="none" />
      <G stroke="#93B95A" strokeWidth={2} fill="none">
        <Path d="M130 212 L 110 160" />
        <Path d="M190 172 L 168 112" />
        <Path d="M250 128 L 236 78" />
        <Path d="M150 200 L 196 238" />
        <Path d="M220 152 L 270 196" />
        <Path d="M290 104 L 330 140" />
      </G>
      {SPOTS.map(([x, y, rx, ry, a], i) => (
        <G key={i} transform={`rotate(${a} ${x} ${y})`}>
          <Ellipse cx={x} cy={y} rx={rx + 6} ry={ry + 6} fill="#CDB64A" opacity={0.55} />
          <Ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#6B4520" />
          <Ellipse cx={x} cy={y} rx={rx * 0.62} ry={ry * 0.62} fill="none" stroke="#3A2410" strokeWidth={1.6} />
          <Ellipse cx={x} cy={y} rx={rx * 0.28} ry={ry * 0.28} fill="#3A2410" />
          {rings && <Ring cx={x} cy={y} rx={rx + 14} ry={ry + 14} seen={!!rings[i]} />}
        </G>
      ))}
    </Svg>
  );
}

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/** `.lring`: hidden until seen, then pops in from double size (`ringIn`, 420ms). */
function Ring({ cx, cy, rx, ry, seen }: { cx: number; cy: number; rx: number; ry: number; seen: boolean }) {
  const { reduceMotion } = useTheme();
  // 0 = hidden, 1 = in place. Shown on first render without a pop.
  const p = useSharedValue(seen ? 1 : 0);
  useEffect(() => {
    if (!seen) p.value = 0;
    else if (reduceMotion) p.value = 1;
    else if (p.value < 1) p.value = withTiming(1, { duration: 420, easing: ease.pop });
  }, [seen, reduceMotion, p]);
  const props = useAnimatedProps(() => {
    const s = 2 - p.value;
    return { rx: rx * s, ry: ry * s, strokeWidth: 3.5 * s, opacity: Math.min(1, Math.max(0, p.value)) };
  });
  return <AnimatedEllipse cx={cx} cy={cy} fill="none" stroke="#E9A23B" animatedProps={props} />;
}

/**
 * Where each spot sits vertically (0 = top, 1 = bottom) when the leaf photo fills a `w`×`h` box
 * with `slice`, so the scan can pop each ring as the beam passes it.
 */
export function spotFractions(w: number, h: number) {
  const s = Math.max(w / 400, h / 300);
  const offY = (h - 300 * s) / 2;
  return SPOTS.map(([, y]) => Math.min(1, Math.max(0, (offY + y * s) / h)));
}

export const SPOT_COUNT = SPOTS.length;
const WEED_PETALS = [0, 45, 90, 135, 180, 225, 270, 315];

/** `fieldSVG()`: crop rows with three weeds. */
export function FieldPhoto() {
  const crops: ReactNode[] = [];
  for (let y = 40; y <= 280; y += 60)
    for (let x = 20; x <= 400; x += 38)
      crops.push(
        <G key={`${x}-${y}`}>
          <Circle cx={x} cy={y} r={11} fill="#4F8A2E" />
          <Circle cx={x - 4} cy={y - 4} r={5} fill="#6FA845" />
        </G>,
      );
  const weed = (cx: number, cy: number) =>
    WEED_PETALS.map((a) => (
      <Ellipse key={`${cx}-${a}`} cx={cx} cy={cy - 13} rx={6} ry={14} fill="#B5D24E" stroke="#6E8C22" strokeWidth={1.5} transform={`rotate(${a} ${cx} ${cy})`} />
    ));
  return (
    <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
      <Rect width={400} height={300} fill="#8B6B45" />
      <G fill="#7A5C39">
        {[70, 130, 190, 250].map((y) => (
          <Rect key={y} y={y} width={400} height={8} />
        ))}
      </G>
      {crops}
      {weed(92, 92)}
      {weed(262, 150)}
      {weed(152, 222)}
    </Svg>
  );
}

/** `homeLeaf`: the leaf shown in the home lens (viewBox 300×260). */
export function HomeLeafArt({ width }: { width: number }) {
  return (
    <Svg width={width} height={(width * 260) / 300} viewBox="0 0 300 260">
      <Path d="M20 250 C 40 110 160 26 300 14 C 290 140 186 236 20 250 Z" fill="#558A37" />
      <Path d="M20 250 C 116 186 214 104 300 14" stroke="#86B65C" strokeWidth={5} fill="none" strokeLinecap="round" />
      <G stroke="#6FA049" strokeWidth={3} fill="none" strokeLinecap="round">
        <Path d="M96 196 L 80 140" />
        <Path d="M150 152 L 134 92" />
        <Path d="M206 108 L 196 56" />
        <Path d="M120 178 L 168 220" />
        <Path d="M180 134 L 232 172" />
        <Path d="M240 80 L 282 108" />
      </G>
      <Ellipse cx={170} cy={168} rx={17} ry={12} fill="#C2AE45" opacity={0.75} />
      <Ellipse cx={170} cy={168} rx={10} ry={7} fill="#4A2F16" />
      <Ellipse cx={212} cy={74} rx={12} ry={9} fill="#C2AE45" opacity={0.75} />
      <Ellipse cx={212} cy={74} rx={7} ry={5} fill="#4A2F16" />
      <Ellipse cx={118} cy={214} rx={9} ry={7} fill="#C2AE45" opacity={0.75} />
      <Ellipse cx={118} cy={214} rx={5} ry={4} fill="#4A2F16" />
    </Svg>
  );
}

/**
 * `homeField`: crop rows with one weed (viewBox 300×190).
 * The pulsing amber box is drawn by the caller so it can animate; see HOME_FIELD_BOX.
 */
export function HomeFieldArt({ width }: { width: number }) {
  const crops: ReactNode[] = [];
  for (let y = 26; y <= 170; y += 36)
    for (let x = 14; x <= 300; x += 30) {
      if (x === 164 && y === 98) continue;
      crops.push(
        <G key={`${x}-${y}`}>
          <Circle cx={x} cy={y} r={8} fill="#5E8F3A" />
          <Circle cx={x - 3} cy={y - 3} r={3.5} fill="#79AA4F" />
        </G>,
      );
    }
  return (
    <Svg width={width} height={(width * 190) / 300} viewBox="0 0 300 190">
      <G fill="#4A3626">
        {[42, 78, 114, 150].map((y) => (
          <Rect key={y} y={y} width={300} height={6} rx={3} />
        ))}
      </G>
      {crops}
      {WEED_PETALS.map((a) => (
        <Ellipse key={a} cx={164} cy={88} rx={5} ry={11} fill="#B5D24E" transform={`rotate(${a} 164 98)`} />
      ))}
    </Svg>
  );
}

/** The `.pulse-box` rect in homeField, in viewBox units. */
export const HOME_FIELD_BOX = { x: 136, y: 70, w: 56, h: 56, rx: 10, stroke: 4, color: "#EFA83C" } as const;
