import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import type { HomeMode } from "@/state/session";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row } from "@/theme/rtl";
import { LeafIcon, RoverIcon, WeedIcon } from "../icons";

type Props = { mode: HomeMode; onChange: (m: HomeMode) => void; onRover: () => void };

/**
 * `.mode-seg`: Sick plant / Weeds switch with a sliding green or soil thumb, plus CropSager (not in
 * the design), which opens the rover screen instead of switching the camera. With three options the
 * icon sits above the label so all three fit on a small phone.
 */
export function ModeSwitch({ mode, onChange, onRover }: Props) {
  const { c, t, rtl, dark, reduceMotion } = useTheme();
  const [w, setW] = useState(0);
  const mi = mode === "weed" ? 1 : 0;
  const thumbW = (w - 10) / 3;
  const m = reduceMotion ? 0 : 1;
  const weedColors: [string, string] = dark ? ["#6A4F38", "#4E3A29"] : ["#4A3727", c.soil];

  return (
    <View
      style={[styles.seg, row(rtl), { backgroundColor: c.film }]}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      accessibilityLabel={t("homeAsk")}
    >
      {w > 0 && (
        <Animated.View
          key={rtl ? "rtl" : "ltr"}
          pointerEvents="none"
          style={[
            styles.thumb,
            rtl ? { right: 5 } : { left: 5 },
            {
              width: thumbW,
              transform: [{ translateX: mi * thumbW * (rtl ? -1 : 1) }],
              transitionProperty: "transform",
              transitionDuration: 460 * m,
              transitionTimingFunction: css.slide,
            },
          ]}
        >
          <Skin visible={mi === 0} lip={c.frondDeep} shine={0.22} colors={[c.frondHi, c.frond]} m={m} />
          <Skin visible={mi === 1} lip={c.soilDeep} shine={0.14} colors={weedColors} m={m} />
        </Animated.View>
      )}
      <SegButton label={t("sick")} checked={mode === "leaf"} Icon={LeafIcon} onPress={() => onChange("leaf")} />
      <SegButton label={t("weeds")} checked={mode === "weed"} Icon={WeedIcon} onPress={() => onChange("weed")} />
      <SegButton label={t("cropsager")} checked={false} Icon={RoverIcon} onPress={onRover} role="button" />
    </View>
  );
}

type SegProps = { label: string; checked: boolean; Icon: typeof LeafIcon; onPress: () => void; role?: "radio" | "button" };

function SegButton({ label, checked, Icon, onPress, role = "radio" }: SegProps) {
  const { c, z, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  const m = reduceMotion ? 0 : 1;
  const fade = { transitionProperty: "opacity", transitionDuration: 260 * m, transitionTimingFunction: "ease-out" } as const;
  return (
    <Pressable
      style={styles.btnHit}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole={role}
      accessibilityState={role === "radio" ? { checked } : undefined}
      accessibilityLabel={label}
    >
      <Animated.View
        style={[
          styles.btn,
          { minHeight: 58 * z },
          { transform: [{ scale: pressed ? 0.97 : 1 }], transitionProperty: "transform", transitionDuration: 160 * m },
        ]}
      >
        {/* icon colour follows the label: two copies cross-fade */}
        <View>
          <Animated.View style={[{ opacity: checked ? 0 : 1 }, fade]}>
            <Icon size={20 * z} color={c.muted} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: checked ? 1 : 0 }, fade]}>
            <Icon size={20 * z} color="#fff" />
          </Animated.View>
        </View>
        <Animated.Text
          style={[
            styles.label,
            { fontSize: 15 * z, color: checked ? "#fff" : c.muted },
            { transitionProperty: "color", transitionDuration: 260 * m, transitionTimingFunction: "ease-out" },
          ]}
          numberOfLines={1}
        >
          {label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

type SkinProps = { visible: boolean; lip: string; shine: number; colors: [string, string]; m: number };

/** One thumb skin; the green and soil skins cross-fade over 300ms when the mode changes. */
function Skin({ visible, lip, shine, colors, m }: SkinProps) {
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.skin,
        { boxShadow: `0 2px 0 ${lip}`, opacity: visible ? 1 : 0 },
        { transitionProperty: "opacity", transitionDuration: 300 * m, transitionTimingFunction: "ease-out" },
      ]}
    >
      <LinearGradient colors={colors} style={[StyleSheet.absoluteFill, styles.skin]} />
      <View style={[styles.highlight, { backgroundColor: `rgba(255,255,255,${shine})` }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  seg: { position: "relative", padding: 5, borderRadius: 22 },
  thumb: { position: "absolute", top: 5, bottom: 5 },
  skin: { borderRadius: 17 },
  // inset 0 1px 0 rgba(255,255,255,.22)
  highlight: { position: "absolute", top: 0, left: 12, right: 12, height: 1 },
  btnHit: { flex: 1, zIndex: 1 },
  btn: { borderRadius: 17, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 4 },
  label: { fontFamily: body[600] },
});
