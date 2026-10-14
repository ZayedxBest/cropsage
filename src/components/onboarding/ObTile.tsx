import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";
import { CheckIcon, PathIcon } from "../icons";

const tileBounce = { "0%": { transform: [{ scale: 1 }] }, "40%": { transform: [{ scale: 1.04 }] }, "100%": { transform: [{ scale: 1 }] } };

type Props = {
  label: string;
  on: boolean;
  onPress: () => void;
  /** Leading emoji (`.emo`) for crop tiles. */
  emoji?: string;
  /** Leading icon path data in a soft square (`.oi`) for option rows. */
  icon?: string[];
  /** Bumps each time this number changes (`.bounce`). */
  bounce: number;
  style?: StyleProp<ViewStyle>;
};

/** `.ob-tile` / `.ob-opt`: a chunky toggle with a lip, turning green with a tick when picked. */
export function ObTile({ label, on, onPress, emoji, icon, bounce, style }: Props) {
  const { c, rtl, z, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  const m = reduceMotion ? 0 : 1;
  const lip = on ? c.frond : c.line;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={style}
    >
      <Animated.View
        key={bounce}
        style={bounce > 0 && !reduceMotion ? { animationName: tileBounce, animationDuration: "380ms", animationTimingFunction: css.pop } : undefined}
      >
        <Animated.View
          style={[
            styles.tile,
            row(rtl),
            {
              minHeight: 64 * z,
              borderColor: on ? c.frond : c.line,
              backgroundColor: on ? c.frondSoft : c.paper,
              boxShadow: pressed ? `0 0 0 ${lip}` : `0 4px 0 ${lip}`,
              transform: [{ translateY: pressed ? 4 : 0 }],
              transitionProperty: ["borderColor", "backgroundColor", "transform"],
              transitionDuration: [180 * m, 180 * m, 160 * m],
              transitionTimingFunction: ["ease-out", "ease-out", css.ease],
            },
          ]}
        >
          {emoji ? <Text style={{ fontSize: 30 * z, lineHeight: 34 * z }}>{emoji}</Text> : null}
          {icon ? (
            <View style={[styles.oi, { backgroundColor: on ? c.paper : c.film }]}>
              <PathIcon d={icon} color={c.frondText} />
            </View>
          ) : null}
          <Text style={[styles.label, start(rtl), { color: c.ink, fontSize: 17 * z }]}>{label}</Text>
          <Tick on={on} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** `.tick`: the green check badge on a tile's corner. */
export function Tick({ on, style }: { on: boolean; style?: StyleProp<ViewStyle> }) {
  const { c, rtl, reduceMotion } = useTheme();
  return (
    <Animated.View
      key={rtl ? "rtl" : "ltr"}
      pointerEvents="none"
      style={[
        styles.tick,
        rtl ? { left: -9 } : { right: -9 },
        { backgroundColor: c.frond, boxShadow: `0 0 0 3px ${c.paper}` },
        {
          transform: [{ scale: on ? 1 : 0 }],
          transitionProperty: "transform",
          transitionDuration: reduceMotion ? 0 : 340,
          transitionTimingFunction: css.pop,
        },
        style,
      ]}
    >
      <CheckIcon size={16} color="#fff" />
    </Animated.View>
  );
}

/** Collapsible "Other" answer area (`.ob-other`): grows open over 320ms. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const { reduceMotion } = useTheme();
  const [h, setH] = useState(0);
  const m = reduceMotion ? 0 : 1;
  return (
    <Animated.View
      style={{
        overflow: "hidden",
        height: open ? h : 0,
        marginTop: open ? 12 : 0,
        transitionProperty: ["height", "marginTop"],
        transitionDuration: [320 * m, 320 * m],
        transitionTimingFunction: [css.ease, css.ease],
      }}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      accessibilityElementsHidden={!open}
    >
      <View style={styles.measure} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tile: { position: "relative", borderWidth: 2, borderRadius: 20, alignItems: "center", gap: 12, paddingHorizontal: 14 },
  oi: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  label: { flex: 1, fontFamily: body[600] },
  tick: {
    position: "absolute",
    top: -9,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  measure: { position: "absolute", left: 0, right: 0, top: 0, paddingBottom: 5 },
});
