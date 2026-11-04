import { forwardRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewInstance, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row } from "@/theme/rtl";

export type BtnVariant = "amber" | "dark" | "frond" | "line" | "text";

type Props = {
  variant: BtnVariant;
  label: string;
  /** Second line (`.btn small`). */
  sub?: string;
  /** Leading icon; makes the button a row (`.btn.row`). */
  icon?: ReactNode;
  /** Text/border colour for `line` and `text` buttons (CSS currentColor). */
  color?: string;
  onPress?: () => void;
  disabled?: boolean;
  /** Opacity when disabled (the design varies it per button). */
  disabledOpacity?: number;
  style?: StyleProp<ViewStyle>;
  minHeight?: number;
  fontSize?: number;
  accessibilityLabel?: string;
  /** Hug the label instead of filling the row (`.empty-state .btn{width:auto;padding:0 26px}`). */
  inline?: boolean;
};

/**
 * `.btn` and its variants. Amber, dark and green buttons are tactile keys: a lit top edge and a solid
 * lip that collapses when pressed. Line and text buttons shrink slightly instead.
 */
export const Btn = forwardRef<ViewInstance, Props>(function Btn(
  { variant, label, sub, icon, color, onPress, disabled, disabledOpacity = 0.4, style, minHeight = 64, fontSize = 19, accessibilityLabel, inline },
  ref,
) {
  const { c, z, dark, rtl, highContrast, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  const key = variant === "amber" || variant === "dark" || variant === "frond";
  const m = reduceMotion ? 0 : 1;

  let skin: ViewStyle = {};
  let fg = color ?? c.ink;
  if (variant === "amber") {
    fg = c.kInk;
    skin = keySkin(c.amberHi, c.amber, c.amberDeep, 0.22, pressed);
  } else if (variant === "frond") {
    fg = c.kWhite;
    skin = keySkin(c.frondHi, c.frond, c.frondDeep, 0.22, pressed);
  } else if (variant === "dark") {
    fg = c.kWhite;
    skin = dark ? keySkin("#54412F", "#3E2F22", "#120C08", 0.14, pressed) : keySkin("#3A2B1F", c.kInk, "#000", 0.22, pressed);
  } else if (variant === "line") {
    skin = { borderWidth: highContrast ? 3 : 2, borderColor: fg, backgroundColor: "transparent" };
  }

  // A disabled key loses its lip (`.ob-next:disabled{box-shadow:none}`).
  if (disabled && key) skin = { ...skin, boxShadow: "none" };

  const motion: ViewStyle = key
    ? { transform: [{ translateY: pressed ? 3 : 0 }] }
    : { transform: [{ scale: pressed && !disabled ? 0.97 : 1 }] };

  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (sub ? `${label}. ${sub}` : label)}
      accessibilityState={{ disabled: !!disabled }}
      style={style}
    >
      <Animated.View
        style={[
          styles.btn,
          { minHeight: (variant === "text" ? 52 : minHeight) * z, opacity: disabled ? disabledOpacity : 1 },
          icon ? [row(rtl), styles.row] : null,
          inline ? styles.inline : null,
          skin,
          motion,
          {
            transitionProperty: "transform",
            transitionDuration: (key ? 140 : 160) * m,
            transitionTimingFunction: css.ease,
          },
        ]}
      >
        {icon}
        <View style={icon ? undefined : styles.col}>
          <Text
            style={[
              styles.label,
              {
                color: fg,
                fontSize: fontSize * z,
                fontFamily: variant === "text" ? body[500] : body[600],
                textDecorationLine: variant === "text" ? "underline" : "none",
              },
            ]}
          >
            {label}
          </Text>
          {sub ? <Text style={[styles.sub, { color: fg, fontSize: 15 * z }]}>{sub}</Text> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
});

/** Gradient face, lit top edge and a lip of `lip` colour (`0 3px 0 var(--lip)`), collapsed while pressed. */
export function keySkin(hi: string, lo: string, lip: string, shine: number, pressed = false, lipH = 3): ViewStyle {
  return {
    backgroundColor: lo,
    experimental_backgroundImage: `linear-gradient(180deg, ${hi}, ${lo})`,
    boxShadow: pressed
      ? `inset 0 1px 0 rgba(255,255,255,${Math.max(0, shine - 0.04)}), 0 0 0 ${lip}`
      : `inset 0 1px 0 rgba(255,255,255,${shine}), 0 ${lipH}px 0 ${lip}`,
  };
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 20,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  row: { gap: 10 },
  inline: { width: "auto", paddingVertical: 0, paddingHorizontal: 26 },
  col: { alignItems: "center", gap: 1 },
  label: { textAlign: "center" },
  sub: { fontFamily: body[400], opacity: 0.85, textAlign: "center" },
});
