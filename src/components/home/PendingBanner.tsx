import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated from "react-native-reanimated";

import { route } from "@/lib/nav";
import { useSession } from "@/state/session";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";
import { BellIcon } from "../icons";

// @keyframes drop{from{transform:translateY(-100%)}}
const drop = { from: { transform: [{ translateY: "-100%" as const }] }, to: { transform: [{ translateY: "0%" as const }] } };

/** `.ready` / `.waiting`: shown under the top bar while a second opinion is on its way. */
export function PendingBanner() {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const pending = useSession((s) => s.pending);
  const setPending = useSession((s) => s.setPending);

  if (pending === "waiting") {
    return (
      <Text style={[styles.waiting, start(rtl), { color: c.muted, borderTopColor: c.line, fontSize: 16 * z }]}>
        {t("waiting")}
      </Text>
    );
  }
  if (pending !== "ready") return null;

  return (
    <Animated.View
      style={reduceMotion ? undefined : { animationName: drop, animationDuration: "320ms", animationTimingFunction: css.ease }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          // openSecond
          setPending(null);
          router.push(route("/second"));
        }}
      >
        <LinearGradient colors={[c.amberHi, c.amber]} style={[styles.ready, row(rtl), { paddingVertical: 16 * z }]}>
          <BellIcon size={24 * z} color={c.kInk} />
          <Text style={[styles.readyText, start(rtl), { color: c.kInk, fontSize: 18 * z }]}>{t("ready")}</Text>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ready: { alignItems: "center", gap: 12, paddingHorizontal: 22 },
  readyText: { fontFamily: body[600], flexShrink: 1 },
  waiting: { paddingVertical: 12, paddingHorizontal: 22, borderTopWidth: 1, fontFamily: body[400] },
});
