import { LinearGradient } from "expo-linear-gradient";
import { forwardRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, type ViewInstance } from "react-native";
import Animated from "react-native-reanimated";

import type { HomeMode } from "@/state/session";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row } from "@/theme/rtl";
import { CamIcon } from "../icons";

type Props = {
  mode: HomeMode;
  compact: boolean;
  /** Bumps (`.shoot.bump`) each time this number changes. */
  bump: number;
  onPress: () => void;
};

// @keyframes bump
const bumpKf = { "0%": { transform: [{ scale: 1 }] }, "40%": { transform: [{ scale: 1.03 }] }, "100%": { transform: [{ scale: 1 }] } };

/** `.shoot`: the big "Take photo" key. Green for leaves, soil for weeds, with a lip that collapses on press. */
export const ShootButton = forwardRef<ViewInstance, Props>(function ShootButton({ mode, compact, bump, onPress }, ref) {
  const { c, t, rtl, z, dark, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  const m = reduceMotion ? 0 : 1;

  const weed = mode === "weed";
  const colors: [string, string] = weed ? (dark ? ["#6A4F38", "#4E3A29"] : ["#4A3727", c.soil]) : [c.frondHi, c.frond];
  const lip = weed ? c.soilDeep : c.frondDeep;
  const h = (compact ? 56 : 66) * z;

  return (
    <Animated.View
      key={bump}
      style={
        bump > 0 && !reduceMotion
          ? { animationName: bumpKf, animationDuration: "380ms", animationTimingFunction: css.pop }
          : undefined
      }
    >
      <Pressable
        ref={ref}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        accessibilityRole="button"
        accessibilityLabel={t("take")}
        style={styles.hit}
      >
        {/* 0 3px 0 var(--lip) */}
        <View style={[styles.lip, { top: 3, height: h, backgroundColor: lip }]} />
        <Animated.View
          style={[
            styles.face,
            { minHeight: h },
            {
              transform: [{ translateY: pressed ? 3 : 0 }],
              transitionProperty: "transform",
              transitionDuration: 140 * m,
              transitionTimingFunction: css.ease,
            },
          ]}
        >
          <LinearGradient colors={colors} style={[StyleSheet.absoluteFill, styles.radius]} />
          <View style={[styles.shine, { backgroundColor: pressed ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.22)" }]} />
          <View style={[styles.content, row(rtl), { minHeight: h }]}>
            <CamIcon size={26 * z} color="#fff" />
            <Text style={[styles.label, { fontSize: (compact ? 18 : 20) * z }]}>{t("take")}</Text>
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  hit: { marginBottom: 3 },
  lip: { position: "absolute", left: 0, right: 0, borderRadius: 20 },
  face: { borderRadius: 20, overflow: "hidden" },
  radius: { borderRadius: 20 },
  // inset 0 1px 0 rgba(255,255,255,.22)
  shine: { position: "absolute", top: 0, left: 14, right: 14, height: 1 },
  content: { alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 20 },
  label: { color: "#fff", fontFamily: body[600] },
});
