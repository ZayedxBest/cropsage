import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row } from "@/theme/rtl";
import { BackIcon } from "../icons";

/** `.bar`: the top row of buttons. `over` floats it on top of a photo with white buttons. */
export function Bar({ children, over, style }: { children: ReactNode; over?: boolean; style?: StyleProp<ViewStyle> }) {
  const { rtl, z } = useTheme();
  return (
    <View style={[styles.bar, row(rtl), { minHeight: 76 * z }, over && styles.over, style]} pointerEvents="box-none">
      {children}
    </View>
  );
}

export const Spacer = () => <View style={{ flex: 1 }} />;

type Surface = "film" | "paper" | "over";

function usePress() {
  const [pressed, setPressed] = useState(false);
  return { pressed, bind: { onPressIn: () => setPressed(true), onPressOut: () => setPressed(false) } };
}

/** `.icon`: a 48px round button. */
export function IconButton({
  children,
  onPress,
  label,
  surface = "film",
}: {
  children: ReactNode;
  onPress: () => void;
  label: string;
  surface?: Surface;
}) {
  const { c, z, highContrast, reduceMotion } = useTheme();
  const { pressed, bind } = usePress();
  const bg = surface === "over" ? c.kWhite : surface === "paper" ? c.paper : c.film;
  return (
    <Pressable onPress={onPress} {...bind} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View
        style={[
          styles.icon,
          { width: 48 * z, height: 48 * z, borderRadius: 24 * z, backgroundColor: bg },
          highContrast && { borderWidth: 2, borderColor: surface === "over" ? c.kInk : c.ink },
          {
            transform: [{ scale: pressed ? 0.97 : 1 }],
            transitionProperty: "transform",
            transitionDuration: reduceMotion ? 0 : 160,
            transitionTimingFunction: css.ease,
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

/** A back arrow in an `.icon` button. */
export function BackButton({ onPress, surface = "film" }: { onPress: () => void; surface?: Surface }) {
  const { c, t, rtl, z } = useTheme();
  return (
    <IconButton onPress={onPress} label={t("back")} surface={surface}>
      <BackIcon size={24 * z} color={surface === "over" ? c.kInk : c.ink} flip={rtl} />
    </IconButton>
  );
}

/** `.chip`: a pill text button in the top bar. */
export function Chip({ label, onPress, surface = "film" }: { label: string; onPress: () => void; surface?: Surface }) {
  const { c, z, highContrast, reduceMotion } = useTheme();
  const { pressed, bind } = usePress();
  const bg = surface === "over" ? c.kWhite : surface === "paper" ? c.paper : c.film;
  const fg = surface === "over" ? c.kInk : c.ink;
  return (
    <Pressable onPress={onPress} {...bind} accessibilityRole="button">
      <Animated.View
        style={[
          styles.chip,
          { minHeight: 48 * z, backgroundColor: bg },
          highContrast && { borderWidth: 2, borderColor: fg },
          {
            transform: [{ scale: pressed ? 0.97 : 1 }],
            transitionProperty: "transform",
            transitionDuration: reduceMotion ? 0 : 160,
            transitionTimingFunction: css.ease,
          },
        ]}
      >
        <Text style={{ color: fg, fontFamily: body[500], fontSize: 16 * z }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { alignItems: "center", gap: 10, paddingVertical: 14, paddingHorizontal: 16 },
  over: { position: "absolute", left: 0, right: 0, top: 0, zIndex: 3 },
  icon: { alignItems: "center", justifyContent: "center" },
  chip: { borderRadius: 24, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
});
