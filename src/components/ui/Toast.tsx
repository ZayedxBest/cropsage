import { usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/state/session";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center } from "@/theme/rtl";

const TAB_PATHS = ["/", "/history", "/profile"];

/** `.toast`: a dark pill near the bottom for 2.4s. Sits above the tab bar when the tab bar shows. */
export function Toast() {
  const { c, rtl, z, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const toast = useSession((s) => s.toast);
  const [shown, setShown] = useState<{ msg: string; key: number } | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const show = setTimeout(() => {
      setShown(toast);
      setVisible(true);
    }, 0);
    const hide = setTimeout(() => setVisible(false), 2400);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [toast]);

  if (!shown) return null;
  const navOn = TAB_PATHS.includes(pathname);
  const m = reduceMotion ? 0 : 1;

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        {
          bottom: (navOn ? 104 : 24) + insets.bottom,
          maxWidth: Math.min(width, 440) - 40,
          opacity: visible ? 1 : 0,
          transform: [{ translateY: visible ? 0 : 10 }],
          transitionProperty: ["opacity", "transform"],
          transitionDuration: [180 * m, 240 * m],
          transitionTimingFunction: ["ease-out", css.ease],
          // `.toast` background: var(--k-ink), under the gradient (which animated views can drop).
          backgroundColor: c.kInk,
          experimental_backgroundImage: `linear-gradient(180deg, #3A2B1F, ${c.kInk})`,
        },
      ]}
    >
      <Text style={[styles.text, center(rtl), { color: c.kWhite, fontSize: 18 * z }]}>{shown.msg}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    zIndex: 20,
    alignSelf: "center",
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: 30,
    boxShadow: "0 10px 24px rgba(20,12,5,0.25)",
  },
  text: { fontFamily: body[500] },
});
