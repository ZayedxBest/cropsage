import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row } from "@/theme/rtl";
import { GearIcon } from "../icons";

/** `.bar` on Home: the CropSage wordmark and the settings gear. */
export function HomeBar() {
  const { c, t, rtl, z, highContrast, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);

  return (
    <View style={[styles.bar, row(rtl), { minHeight: 76 * z, paddingVertical: 14 * z }]}>
      {/* The brand is a Latin wordmark in both languages. */}
      <Text style={[styles.brand, { color: c.ink, fontSize: 21 * z, letterSpacing: em(-0.02, 21 * z) }]}>CropSage</Text>
      <Pressable
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        onPress={() => router.push("/settings")}
        accessibilityRole="button"
        accessibilityLabel={t("settings")}
      >
        <Animated.View
          style={[
            styles.icon,
            { width: 48 * z, height: 48 * z, borderRadius: 24 * z, backgroundColor: c.film },
            highContrast && { borderWidth: 2, borderColor: c.ink },
            {
              transform: [{ scale: pressed ? 0.97 : 1 }],
              transitionProperty: "transform",
              transitionDuration: reduceMotion ? 0 : 160,
              transitionTimingFunction: css.ease,
            },
          ]}
        >
          <GearIcon size={24 * z} color={c.ink} />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { alignItems: "center", gap: 10, paddingHorizontal: 16 },
  brand: { fontFamily: display[800], flex: 1 },
  icon: { alignItems: "center", justifyContent: "center" },
});
