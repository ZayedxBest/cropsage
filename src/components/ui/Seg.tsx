import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row } from "@/theme/rtl";
import { keySkin } from "./Button";

export type SegOption<V> = { value: V; label: ReactNode; a11y: string };

type Props<V> = {
  value: V;
  options: SegOption<V>[];
  onChange: (v: V) => void;
  label: string;
  /** Always left-to-right with a sliding pill (the language switch: `.seg[dir="ltr"]`). */
  sliding?: boolean;
  /** Track colour; paper inside a settings card, film on Welcome. */
  track?: string;
};

/** `.seg`: a segmented radio group. The chosen option is a green key. */
export function Seg<V extends string | number>({ value, options, onChange, label, sliding, track }: Props<V>) {
  const { c, z, rtl, reduceMotion } = useTheme();
  const [w, setW] = useState(0);
  const idx = options.findIndex((o) => o.value === value);
  const m = reduceMotion ? 0 : 1;
  const pillW = w / options.length - 6;

  return (
    <View
      style={[styles.seg, sliding ? styles.ltr : row(rtl), { backgroundColor: track ?? c.paper }]}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {sliding && w > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            { width: pillW },
            keySkin(c.frondHi, c.frond, c.frondDeep, 0.22),
            {
              transform: [{ translateX: idx * (pillW + 4) }],
              transitionProperty: "transform",
              transitionDuration: 420 * m,
              transitionTimingFunction: css.slideSoft,
            },
          ]}
        />
      )}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            style={styles.hit}
            onPress={() => !on && onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.a11y}
          >
            <Animated.View
              style={[
                styles.btn,
                { minHeight: 46 * z },
                on && !sliding ? keySkin(c.frondHi, c.frond, c.frondDeep, 0.22) : null,
              ]}
            >
              {typeof o.label === "string" ? (
                <Animated.Text
                  style={[
                    styles.text,
                    { fontSize: 16 * z, color: on ? c.kWhite : c.ink, fontFamily: on ? body[600] : body[500] },
                    { transitionProperty: "color", transitionDuration: 200 * m, transitionTimingFunction: "ease-out" },
                  ]}
                  numberOfLines={1}
                >
                  {o.label}
                </Animated.Text>
              ) : (
                <View>{o.label}</View>
              )}
            </Animated.View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The "A" glyphs in the Text size switch. */
export function AaLabel({ size, on }: { size: number; on: boolean }) {
  const { c, z } = useTheme();
  return <Text style={{ fontFamily: "Alexandria_700Bold", fontSize: size * z, lineHeight: size * z * 1.1, color: on ? c.kWhite : c.ink }}>A</Text>;
}

const styles = StyleSheet.create({
  seg: { gap: 4, padding: 4, borderRadius: 16, position: "relative" },
  ltr: { flexDirection: "row" },
  pill: { position: "absolute", top: 4, bottom: 4, left: 4, borderRadius: 12 },
  hit: { flex: 1, zIndex: 1 },
  btn: { borderRadius: 12, alignItems: "center", justifyContent: "center" },
  text: { textAlign: "center" },
});
