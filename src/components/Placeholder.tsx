import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { display, em, useTheme } from "@/theme";
import { row, start } from "@/theme/rtl";
import { BackIcon } from "./icons";
import { NAV_PAD } from "./TabBar";

type Props = {
  /** Page title, already translated. */
  title?: string;
  back?: boolean;
  /** Clears the floating tab bar. */
  tabs?: boolean;
  /** Dark camera background (`.cam`). */
  camera?: boolean;
};

/**
 * Temporary stand-in for screens that are not ported yet, so the tab bar and buttons have
 * somewhere to go. It shows only the page title and a back button. Replace it when porting each screen.
 */
export function Placeholder({ title, back, tabs, camera }: Props) {
  const { c, t, rtl, z } = useTheme();
  const insets = useSafeAreaInsets();
  const bg = camera ? "#1D150E" : c.paper;
  const fg = camera ? c.kWhite : c.ink;

  return (
    <View style={[styles.screen, { backgroundColor: bg, paddingTop: insets.top, paddingBottom: (tabs ? NAV_PAD * z : 0) + insets.bottom }]}>
      {back && (
        <View style={[styles.bar, row(rtl)]}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={t("back")}
            style={[styles.icon, { backgroundColor: camera ? c.kWhite : c.film }]}
          >
            <BackIcon color={camera ? c.kInk : c.ink} flip={rtl} />
          </Pressable>
        </View>
      )}
      {title && (
        <Text style={[styles.title, start(rtl), { color: fg, fontSize: 34 * z, letterSpacing: em(-0.025, 34 * z) }]}>{title}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { alignItems: "center", gap: 10, paddingVertical: 14, paddingHorizontal: 16, minHeight: 76 },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: display[800], paddingHorizontal: 20, paddingTop: 26 },
});
