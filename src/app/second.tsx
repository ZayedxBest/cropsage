import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HowSheet } from "@/components/debate/HowSheet";
import { Expert } from "@/components/Expert";
import { ChatIcon } from "@/components/icons";
import { ScanPhoto } from "@/components/scan/ScanPhoto";
import { BigName, Lead, Meta, Verdict } from "@/components/scan/Verdict";
import { Bar, BackButton, Spacer } from "@/components/ui/Bar";
import { Btn, keySkin } from "@/components/ui/Button";
import { buzz } from "@/lib/haptics";
import { goHome } from "@/lib/nav";
import { speak } from "@/lib/speech";
import { useChecks } from "@/state/checks";
import { toast } from "@/state/session";
import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";

// @keyframes peek / hop / thump2
const peek = {
  "0%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "80%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "86%": { transform: [{ translateY: -7 }, { scaleX: 1 }, { scaleY: 1 }] },
  "92%": { transform: [{ translateY: 0 }, { scaleX: 1.06 }, { scaleY: 0.92 }] },
  "96%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "100%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
};
const hop = {
  "0%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  "25%": { transform: [{ translateY: 2 }, { scaleX: 1.06 }, { scaleY: 0.9 }] },
  "55%": { transform: [{ translateY: -20 }, { scaleX: 0.96 }, { scaleY: 1.06 }] },
  "80%": { transform: [{ translateY: 0 }, { scaleX: 1.04 }, { scaleY: 0.95 }] },
  "100%": { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
};
const thump2 = { "0%": { transform: [{ scale: 1 }] }, "40%": { transform: [{ scale: 1.08 }] }, "100%": { transform: [{ scale: 1 }] } };

/** `second()`: the experts' agreed answer, what to do now, and the way into the debate. */
export default function Second() {
  const { c, t, rtl, z } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // Opened from a saved check: no Save button, and Back returns there (`S.backTo`).
  const { from } = useLocalSearchParams<{ from?: string }>();
  const add = useChecks((s) => s.add);
  const [how, setHow] = useState(false);

  useEffect(() => {
    speak(`${t("expertsSay")} ${t("early")}. ${t("metaFairly")} ${t("todo")}. ${t("s1")} ${t("s2")}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const back = () => (from ? router.back() : goHome());
  const save = () => {
    add({ t: "rEarly", kind: "leaf" });
    goHome();
    toast(t("saved"));
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <ScanPhoto kind="leaf" height={Math.min(0.3 * height, 240)} />
        <Verdict tone="frond" rise>
          <Lead color={c.kWhite}>{t("expertsSay")}</Lead>
          <BigName color={c.kWhite}>{t("early")}</BigName>
          <Meta color={c.kWhite}>{t("metaFairly")}</Meta>
          <Text style={[styles.changed, start(rtl), { fontSize: 17 * z }]}>{t("replaces")}</Text>
        </Verdict>

        <View style={styles.todo}>
          <Text
            accessibilityRole="header"
            style={[styles.todoH, start(rtl), { color: c.ink, fontSize: 24 * z, letterSpacing: em(-0.015, 24 * z) }]}
          >
            {t("todo")}
          </Text>
          <View style={styles.steps}>
            {(["s1", "s2", "s3"] as const).map((k, i) => (
              <View key={k} style={[styles.li, row(rtl)]}>
                <Text style={[styles.num, { color: c.frondText, fontSize: 30 * z, lineHeight: 30 * z }]}>{i + 1}</Text>
                <Text style={[styles.liText, start(rtl), { color: c.ink, fontSize: 18 * z, lineHeight: 18 * z * 1.45 }]}>{t(k)}</Text>
              </View>
            ))}
          </View>
        </View>

        <HowCard onOpen={() => setHow(true)} />

        <View style={[styles.actions, { paddingBottom: 31 + insets.bottom }]}>
          {!from && <Btn variant="frond" label={t("save")} onPress={save} />}
          <Btn variant="line" label={t("send")} color={c.ink} onPress={() => toast(t("sent"))} />
        </View>
      </ScrollView>

      <Bar over style={{ top: insets.top }}>
        <BackButton surface="over" onPress={back} />
        <Spacer />
      </Bar>

      <HowSheet visible={how} onClose={() => setHow(false)} />
    </View>
  );
}

/** `.how-card`: the three experts peeking, inviting you to read their debate. */
function HowCard({ onOpen }: { onOpen: () => void }) {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  const [go, setGo] = useState(0);

  const press = () => {
    setGo((n) => n + 1);
    buzz(8);
    setTimeout(onOpen, reduceMotion ? 0 : 320);
  };

  return (
    <Pressable onPress={press} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} accessibilityRole="button">
      <Animated.View
        style={[
          styles.card,
          row(rtl),
          { minHeight: 78 * z, backgroundColor: c.frondSoft },
          rtl ? { paddingLeft: 12, paddingRight: 10 } : { paddingLeft: 10, paddingRight: 12 },
          {
            transform: [{ scale: pressed ? 0.98 : 1 }],
            transitionProperty: "transform",
            transitionDuration: reduceMotion ? 0 : 160,
            transitionTimingFunction: css.ease,
          },
        ]}
      >
        <View style={[styles.squad, row(rtl)]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {(["sprout", "hat", "leaf"] as const).map((k, i) => (
            <Animated.View
              key={`${k}-${go}-${rtl ? "rtl" : "ltr"}`}
              style={[
                styles.hcA,
                i ? (rtl ? { marginRight: -22 } : { marginLeft: -22 }) : null,
                !reduceMotion &&
                  (go
                    ? { animationName: hop, animationDuration: "440ms", animationTimingFunction: css.pop, animationDelay: i * 70, animationFillMode: "both" }
                    : {
                        animationName: peek,
                        animationDuration: "4.4s",
                        animationTimingFunction: "ease-in-out",
                        animationIterationCount: "infinite",
                        animationDelay: i * 140 + 1400,
                      }),
              ]}
            >
              <Expert kind={k} size={50} bobbing={false} />
            </Animated.View>
          ))}
        </View>
        <View style={styles.hcText}>
          <Text style={[styles.hcStrong, start(rtl), { color: c.ink, fontSize: 17 * z }]} numberOfLines={1}>
            {t("howCta")}
          </Text>
          <Text style={[styles.hcSmall, start(rtl), { color: c.muted, fontSize: 14 * z }]}>{t("howSub")}</Text>
        </View>
        <Animated.View
          key={go}
          style={[
            styles.play,
            keySkin(c.frondHi, c.frond, c.frondDeep, 0.22),
            go > 0 && !reduceMotion && { animationName: thump2, animationDuration: "380ms", animationTimingFunction: css.pop },
          ]}
        >
          <View style={rtl ? { transform: [{ scaleX: -1 }], marginRight: 2 } : { marginLeft: 2 }}>
            <ChatIcon size={22} color="#fff" />
          </View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  changed: {
    fontFamily: body[400],
    color: "#fff",
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 2,
    borderTopColor: "rgba(255,255,255,0.35)",
  },
  todo: { paddingTop: 26, paddingHorizontal: 24, paddingBottom: 8 },
  todoH: { fontFamily: display[700], marginBottom: 14 },
  steps: { gap: 16 },
  li: { gap: 12, alignItems: "flex-start" },
  num: { width: 44, fontFamily: display[800] },
  liText: { flex: 1, fontFamily: body[400] },
  card: {
    alignItems: "center",
    gap: 10,
    marginTop: 24,
    marginHorizontal: 20,
    marginBottom: 4,
    paddingVertical: 12,
    borderRadius: 24,
  },
  squad: { paddingTop: 4, flexShrink: 0 },
  hcA: { width: 50, height: 50, transformOrigin: "50% 100%" },
  hcText: { flex: 1, minWidth: 0, gap: 2 },
  hcStrong: { fontFamily: body[600], lineHeight: 20 },
  hcSmall: { fontFamily: body[400] },
  play: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  actions: { paddingTop: 12, paddingHorizontal: 20, gap: 10, marginTop: "auto" },
});
