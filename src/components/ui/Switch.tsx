import { Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { useTheme } from "@/theme";
import { css } from "@/theme/motion";

/** `.switch`: 58×36 toggle; the knob springs across with the pop curve. */
export function Switch({ value, onChange, label }: { value: boolean; onChange: () => void; label: string }) {
  const { c, rtl, reduceMotion } = useTheme();
  const m = reduceMotion ? 0 : 1;
  return (
    <Pressable onPress={onChange} accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label}>
      <View style={[styles.track, { backgroundColor: c.line }]}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.on,
            { backgroundColor: c.frond, experimental_backgroundImage: `linear-gradient(180deg, ${c.frondHi}, ${c.frond})` },
            { opacity: value ? 1 : 0, transitionProperty: "opacity", transitionDuration: 220 * m, transitionTimingFunction: "ease-out" },
          ]}
        />
        {/* Re-created when the language flips, so the knob jumps to its new side instead of flinging across. */}
        <Animated.View
          key={rtl ? "rtl" : "ltr"}
          style={[
            styles.knob,
            rtl ? { right: 4 } : { left: 4 },
            {
              transform: [{ translateX: value ? (rtl ? -22 : 22) : 0 }],
              transitionProperty: "transform",
              transitionDuration: 300 * m,
              transitionTimingFunction: css.pop,
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 58, height: 36, borderRadius: 18, flexShrink: 0 },
  on: { borderRadius: 18 },
  knob: {
    position: "absolute",
    top: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#fff",
    boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
  },
});
