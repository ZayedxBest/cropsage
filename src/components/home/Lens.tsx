import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import Svg, { Defs, G, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import type { HomeMode } from "@/state/session";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center } from "@/theme/rtl";
import { HOME_FIELD_BOX, HomeFieldArt, HomeLeafArt } from "../photos";

type Props = { mode: HomeMode; compact: boolean; rotation: number };

// @keyframes breathe / boxPulse
const breathe = { "0%": { transform: [{ scale: 1 }] }, "50%": { transform: [{ scale: 0.94 }] }, "100%": { transform: [{ scale: 1 }] } };
const boxPulse = {
  "0%": { transform: [{ scale: 1 }], opacity: 1 },
  "70%": { transform: [{ scale: 1 }], opacity: 1 },
  "80%": { transform: [{ scale: 1.12 }], opacity: 0.85 },
  "90%": { transform: [{ scale: 0.98 }], opacity: 1 },
  "100%": { transform: [{ scale: 1 }], opacity: 1 },
};

/** `.lens-zone`: the round lens that slides between the leaf and the field, plus its hint. */
export function Lens({ mode, compact, rotation }: Props) {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const m = reduceMotion ? 0 : 1;
  const mi = mode === "weed" ? 1 : 0;

  // .lens{width:min(230px,58vw,27dvh)}, smaller on short screens
  const L = Math.round(compact ? Math.min(200 * z, 0.52 * W, 0.24 * H) : Math.min(230 * z, 0.58 * W, 0.27 * H));

  const leafW = 1.18 * L;
  const fieldW = 1.7 * L;
  const k = fieldW / 300;
  const b = HOME_FIELD_BOX;

  return (
    <View style={[styles.zone, { gap: 10 * z }]}>
      {/* box-shadow: 0 0 0 10px film, 0 0 0 11px line */}
      <View style={{ width: L, height: L, borderRadius: L / 2, boxShadow: `0 0 0 10px ${c.film}, 0 0 0 11px ${c.line}` }}>
        <View style={[styles.lens, { width: L, height: L, borderRadius: L / 2 }]}>
          <Animated.View
            key={rtl ? "rtl" : "ltr"}
            style={[
              styles.track,
              { width: 2 * L, height: L, flexDirection: rtl ? "row-reverse" : "row" },
              rtl ? { right: 0 } : { left: 0 },
              {
                transform: [{ translateX: mi * L * (rtl ? 1 : -1) }],
                transitionProperty: "transform",
                transitionDuration: 560 * m,
                transitionTimingFunction: css.lens,
              },
            ]}
          >
            {/* .pane-leaf */}
            <View style={[styles.pane, { width: L, height: L }]}>
              <Svg width={L} height={L} style={StyleSheet.absoluteFill}>
                <Defs>
                  <RadialGradient id="leafBg" cx={L / 2} cy={0.4 * L} r={0.781 * L} gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor="#E9F4E6" />
                    <Stop offset="1" stopColor={c.frondSoft} />
                  </RadialGradient>
                </Defs>
                <Rect width={L} height={L} fill="url(#leafBg)" />
              </Svg>
              <View style={{ position: "absolute", left: -0.14 * L, top: 0.02 * L, transform: rtl ? [{ scaleX: -1 }] : undefined }}>
                <HomeLeafArt width={leafW} />
              </View>
            </View>
            {/* .pane-weed */}
            <View style={[styles.pane, { width: L, height: L, backgroundColor: "#6B4E36" }]}>
              <View style={{ position: "absolute", left: -0.35 * L, top: -0.06 * L }}>
                <HomeFieldArt width={fieldW} />
                <Animated.View
                  style={[
                    {
                      position: "absolute",
                      left: (b.x - b.stroke / 2) * k,
                      top: (b.y - b.stroke / 2) * k,
                      width: (b.w + b.stroke) * k,
                      height: (b.h + b.stroke) * k,
                      borderRadius: (b.rx + b.stroke / 2) * k,
                      borderWidth: b.stroke * k,
                      borderColor: b.color,
                    },
                    !reduceMotion && {
                      animationName: boxPulse,
                      animationDuration: "2.8s",
                      animationTimingFunction: "ease-in-out",
                      animationIterationCount: "infinite",
                    },
                  ]}
                />
              </View>
            </View>
          </Animated.View>

          {/* .brackets: rotate a quarter turn per mode change, breathing gently */}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [{ rotate: `${rotation}deg` }],
                transitionProperty: "transform",
                transitionDuration: 560 * m,
                transitionTimingFunction: css.brackets,
              },
            ]}
          >
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                !reduceMotion && {
                  animationName: breathe,
                  animationDuration: "2.6s",
                  animationTimingFunction: "ease-in-out",
                  animationIterationCount: "infinite",
                },
              ]}
            >
              <Svg width="100%" height="100%" viewBox="0 0 100 100">
                <G fill="none" stroke="#EFA83C" strokeWidth={4.5} strokeLinecap="round">
                  <Path d="M22 34V26a4 4 0 0 1 4-4h8" />
                  <Path d="M66 22h8a4 4 0 0 1 4 4v8" />
                  <Path d="M78 66v8a4 4 0 0 1-4 4h-8" />
                  <Path d="M34 78h-8a4 4 0 0 1-4-4v-8" />
                </G>
              </Svg>
            </Animated.View>
          </Animated.View>
        </View>
      </View>

      <HintText
        text={t(mode === "leaf" ? "hintLeaf" : "hintWeed")}
        compact={compact}
        color={c.muted}
        z={z}
        rtl={rtl}
        reduce={reduceMotion}
      />
    </View>
  );
}

type HintProps = { text: string; compact: boolean; color: string; z: number; rtl: boolean; reduce: boolean };

/** `.lens-hint`: fades down and back up with the new text 170ms after a mode change. */
function HintText({ text, compact, color, z, rtl, reduce }: HintProps) {
  const [shown, setShown] = useState(text);
  // While the new text waits its 170ms, the old one is faded out ("swap").
  const swap = !reduce && text !== shown;

  useEffect(() => {
    if (reduce || text === shown) return;
    const id = setTimeout(() => setShown(text), 170);
    return () => clearTimeout(id);
  }, [text, shown, reduce]);

  const m = reduce ? 0 : 1;
  return (
    <Animated.Text
      style={[
        styles.hint,
        center(rtl),
        { color, fontSize: (compact ? 15 : 17) * z, minHeight: compact ? 0 : 25 * z },
        {
          opacity: swap ? 0 : 1,
          transform: [{ translateY: swap ? 6 : 0 }],
          transitionProperty: ["opacity", "transform"],
          transitionDuration: [160 * m, 200 * m],
          transitionTimingFunction: ["ease-out", css.ease],
        },
      ]}
    >
      {reduce ? text : shown}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  zone: { flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center" },
  lens: { overflow: "hidden" },
  track: { position: "absolute", top: 0 },
  pane: { overflow: "hidden" },
  hint: { fontFamily: body[400] },
});
