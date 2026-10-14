import { useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type TextStyle } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { start } from "@/theme/rtl";

type Props = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
};

const fadeIn = { from: { opacity: 0 }, to: { opacity: 1 } };
const fadeOut = { from: { opacity: 1 }, to: { opacity: 0 } };
const sheetIn = { from: { transform: [{ translateY: "100%" as const }] }, to: { transform: [{ translateY: "0%" as const }] } };
const sheetOut = { from: { transform: [{ translateY: "0%" as const }] }, to: { transform: [{ translateY: "100%" as const }] } };

/**
 * `.scrim` + `.sheet`: a bottom sheet that slides up (340ms) over a dimmed screen.
 * Closing plays the 200ms exit before it disappears. Tap the scrim or press back to close.
 */
export function Sheet({ visible, onClose, children }: Props) {
  const { c, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [leaving, setLeaving] = useState(false);

  if (visible && !mounted) setMounted(true);
  if (!visible && mounted && !leaving) setLeaving(true);

  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(
      () => {
        setLeaving(false);
        setMounted(false);
      },
      reduceMotion ? 0 : 200,
    );
    return () => clearTimeout(id);
  }, [leaving, reduceMotion]);

  if (!mounted) return null;
  const d = (ms: number) => (reduceMotion ? 1 : ms);

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View
        style={[
          styles.scrim,
          { animationName: leaving ? fadeOut : fadeIn, animationDuration: d(200), animationTimingFunction: "ease-out", animationFillMode: "forwards" },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="" importantForAccessibility="no" />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: c.paper, maxHeight: height * 0.86 },
            {
              animationName: leaving ? sheetOut : sheetIn,
              animationDuration: d(leaving ? 200 : 340),
              animationTimingFunction: css.drawer,
              animationFillMode: "forwards",
            },
          ]}
        >
          <ScrollView
            bounces={false}
            overScrollMode="never"
            contentContainerStyle={{ paddingTop: 12, paddingHorizontal: 22, paddingBottom: 24 + insets.bottom }}
          >
            <View style={[styles.grab, { backgroundColor: c.line }]} />
            {children}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

/** `.sheet h2` */
export function SheetTitle({ children, style }: { children: ReactNode; style?: TextStyle }) {
  const { c, rtl, z } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[{ fontFamily: display[800], color: c.ink, fontSize: 26 * z, letterSpacing: em(-0.02, 26 * z), marginBottom: 12 }, start(rtl), style]}
    >
      {children}
    </Text>
  );
}

/** `.sheet p` */
export function SheetP({ children }: { children: ReactNode }) {
  const { c, rtl, z } = useTheme();
  return <Text style={[{ fontFamily: body[400], color: c.ink, fontSize: 18 * z, lineHeight: 18 * z * 1.45, marginBottom: 12 }, start(rtl)]}>{children}</Text>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(20,13,7,0.55)", justifyContent: "flex-end", alignItems: "center" },
  sheet: { width: "100%", maxWidth: 440, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: "hidden" },
  grab: { width: 44, height: 5, borderRadius: 3, alignSelf: "center", marginBottom: 18 },
});
