import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Expert, SQUAD } from "@/components/Expert";
import { BoltIcon, CamIcon, ChatIcon } from "@/components/icons";
import { Btn } from "@/components/ui/Button";
import { Seg } from "@/components/ui/Seg";
import { buzz } from "@/lib/haptics";
import { route } from "@/lib/nav";
import { useOb } from "@/state/onboarding";
import { useSettings } from "@/state/settings";
import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center, row, start } from "@/theme/rtl";

const perchIn = {
  from: { opacity: 0, transform: [{ translateY: 40 }, { scale: 0.4 }] },
  to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
};
const bubbleIn = { from: { opacity: 0, transform: [{ scale: 0.4 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const fadeIn2 = { from: { opacity: 0, transform: [{ translateY: 6 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

/** `welcome()`: first open. Meet the experts, pick a language, get started. */
export default function Welcome() {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const lang = useSettings((s) => s.lang);
  const setSetting = useSettings((s) => s.set);

  // Entrance animations run once; switching language keeps everything in place (`.still`).
  const fade = (delay: number) =>
    reduceMotion
      ? undefined
      : { animationName: fadeIn2, animationDuration: "420ms", animationDelay: delay, animationTimingFunction: "ease-out" as const, animationFillMode: "both" as const };

  const getStarted = () => {
    buzz([10, 30, 16]);
    useOb.getState().start();
    router.replace(route("/onboard"));
  };

  const points = [
    { Icon: CamIcon, key: "wp1" as const, d: 520 },
    { Icon: BoltIcon, key: "wp2" as const, d: 600 },
    { Icon: ChatIcon, key: "wp3" as const, d: 680 },
  ];

  return (
    <ScrollView
      style={{ backgroundColor: c.paper }}
      contentContainerStyle={[
        styles.welcome,
        {
          paddingTop: 56 + insets.top,
          paddingBottom: 26 + insets.bottom,
          experimental_backgroundImage: `linear-gradient(180deg, ${c.frondSoft} 0%, ${c.paper} 44%)`,
        },
      ]}
    >
      <View style={[styles.squad, row(rtl)]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View
          style={[
            styles.bubble,
            { backgroundColor: c.paper },
            !reduceMotion && { animationName: bubbleIn, animationDuration: "480ms", animationDelay: 520, animationTimingFunction: css.pop, animationFillMode: "both" },
          ]}
        >
          <Text style={[styles.bubbleText, { color: c.ink, fontSize: 18 * z }]}>{t("wlHello")}</Text>
          <View style={[styles.tail, { backgroundColor: c.paper }]} />
        </Animated.View>
        {SQUAD.map((s, i) => {
          const size = i === 1 ? 116 : 96;
          return (
            <Animated.View
              key={s.kind}
              style={[
                { width: size, height: size, marginHorizontal: -6, zIndex: i === 1 ? 1 : 0 },
                !reduceMotion && { animationName: perchIn, animationDuration: "600ms", animationDelay: 120 + i * 110, animationTimingFunction: css.pop, animationFillMode: "both" },
              ]}
            >
              <Expert kind={s.kind} size={size} />
            </Animated.View>
          );
        })}
      </View>

      <Animated.Text
        accessibilityRole="header"
        style={[
          styles.title,
          center(rtl),
          { color: c.ink, fontSize: 32 * z, lineHeight: 32 * z * 1.1, letterSpacing: em(-0.025, 32 * z) },
          fade(360),
        ]}
      >
        {t("wlTitle")}
      </Animated.Text>
      <Animated.Text style={[styles.sub, center(rtl), { color: c.muted, fontSize: 18 * z }, fade(440)]}>{t("wlSub")}</Animated.Text>

      <View style={styles.points}>
        {points.map(({ Icon, key, d }) => (
          <Animated.View key={key} style={[styles.point, row(rtl), fade(d)]}>
            <View style={[styles.ic, { backgroundColor: c.frondSoft }]}>
              <Icon size={22} color={c.frondText} />
            </View>
            <Text style={[styles.pointText, start(rtl), { color: c.ink, fontSize: 17 * z }]}>{t(key)}</Text>
          </Animated.View>
        ))}
      </View>

      <Animated.View style={[styles.bottom, fade(760)]}>
        <Text style={[styles.langLab, start(rtl), { color: c.muted, fontSize: 15 * z }]}>{t("set_lang")}</Text>
        <Seg
          sliding
          track={c.film}
          value={lang}
          label={t("set_lang")}
          onChange={(v) => {
            setSetting("lang", v);
            buzz(6);
          }}
          options={[
            { value: "en", label: "English", a11y: "English" },
            { value: "ar", label: "العربية", a11y: "العربية" },
          ]}
        />
        <Btn variant="frond" label={t("getStarted")} fontSize={20} onPress={getStarted} style={{ marginTop: 8 }} />
        {/* Not in the design: added on request, for a farmer opening the app on a new phone. */}
        <Pressable
          accessibilityRole="link"
          onPress={() => {
            buzz(6);
            router.push(route("/restore"));
          }}
          hitSlop={10}
          style={styles.restore}
        >
          <Text style={[styles.restoreText, center(rtl), { color: c.frondText, fontSize: 15 * z }]}>{t("restoreTitle")}</Text>
        </Pressable>
        <Text style={[styles.fine, center(rtl), { color: c.muted, fontSize: 14 * z }]}>{t("fineAI")}</Text>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  welcome: { flexGrow: 1, paddingHorizontal: 22 },
  squad: { position: "relative", justifyContent: "center", alignItems: "flex-end", marginTop: 34 },
  bubble: {
    position: "absolute",
    top: -40,
    alignSelf: "center",
    zIndex: 2,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 20,
    boxShadow: "0 6px 18px rgba(20,12,5,0.12)",
    transformOrigin: "50% 100%",
  },
  bubbleText: { fontFamily: body[700] },
  tail: { position: "absolute", bottom: -6, alignSelf: "center", width: 12, height: 12, borderRadius: 2, transform: [{ rotate: "45deg" }] },
  title: { fontFamily: display[800], marginTop: 26 },
  sub: { fontFamily: body[400], marginTop: 8, alignSelf: "center", maxWidth: 300 },
  points: { marginTop: 26, gap: 14 },
  point: { alignItems: "center", gap: 14 },
  ic: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  pointText: { flex: 1, fontFamily: body[500] },
  bottom: { marginTop: "auto", paddingTop: 26, gap: 10 },
  langLab: { fontFamily: body[600], marginHorizontal: 4 },
  restore: { alignSelf: "center", paddingVertical: 4, paddingHorizontal: 8 },
  restoreText: { fontFamily: body[700], textDecorationLine: "underline" },
  fine: { fontFamily: body[400], marginTop: 4 },
});
