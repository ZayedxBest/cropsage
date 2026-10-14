import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import type { Lang } from "@/i18n";
import { useChecks } from "@/state/checks";
import { body, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";
import { BulbIcon } from "../icons";
import { FieldPhoto, LeafPhoto } from "../photos";

/** Home's bottom card: the last saved check, or the tip of the day when there are none. */
export function LastCard() {
  const { c, t, lang, rtl, z, reduceMotion } = useTheme();
  const last = useChecks((s) => s.checks[0]);
  const [pressed, setPressed] = useState(false);
  // tip of the day: Math.floor(Date.now()/864e5)%3+1
  const [tip] = useState(() => (Math.floor(Date.now() / 864e5) % 3) + 1);

  // .home5 .tip-card,.home5 .last-card{padding-top:12px;padding-bottom:12px}
  const card = [styles.card, row(rtl), { backgroundColor: c.film, borderRadius: 24 * z, paddingVertical: 12 * z }];

  if (!last) {
    return (
      <View style={[card, { paddingHorizontal: 16 * z, gap: 14 * z }]}>
        <View style={[styles.tipIc, { width: 44 * z, height: 44 * z, borderRadius: 22 * z, backgroundColor: c.amberSoft }]}>
          <BulbIcon size={22 * z} color={c.amberText} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.small, start(rtl), { color: c.muted, fontSize: 14 * z }]}>{t("tipLabel")}</Text>
          <Text style={[styles.b, start(rtl), { color: c.ink, fontSize: 15 * z, lineHeight: 15 * z * 1.3 }]}>
            {t(`tip${tip}` as "tip1")}
          </Text>
        </View>
      </View>
    );
  }

  // padding: 10px 16px 10px 10px (inline-start 10, inline-end 16)
  return (
    <View style={[card, rtl ? { paddingLeft: 16 * z, paddingRight: 10 * z } : { paddingLeft: 10 * z, paddingRight: 16 * z }, { gap: 14 * z }]}>
      <Pressable
        style={styles.mainHit}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        // Opening a saved check needs the result screens, which are not ported yet.
        onPress={() => {}}
        accessibilityRole="button"
      >
        <Animated.View
          style={[
            styles.main,
            row(rtl),
            { minHeight: 56 * z, gap: 14 * z },
            {
              transform: [{ scale: pressed ? 0.97 : 1 }],
              transitionProperty: "transform",
              transitionDuration: reduceMotion ? 0 : 160,
              transitionTimingFunction: css.ease,
            },
          ]}
        >
          <View style={[styles.thumb, { width: 56 * z, height: 56 * z, borderRadius: 16 * z }]}>
            {last.kind === "field" ? <FieldPhoto /> : <LeafPhoto />}
          </View>
          <View style={styles.text}>
            <Text style={[styles.small, start(rtl), { color: c.muted, fontSize: 14 * z }]}>
              {`${t("lastCheck")}: ${dayLabel(last.ts, lang, t("today"))}`}
            </Text>
            <Text style={[styles.b, start(rtl), { color: c.ink, fontSize: 17 * z, lineHeight: 17 * z * 1.3 }]}>{t(last.t)}</Text>
          </View>
        </Animated.View>
      </Pressable>
      <Pressable
        onPress={() => router.navigate("/history")}
        accessibilityRole="link"
        style={[styles.all, { minHeight: 48 * z }]}
      >
        <Text style={[styles.allText, { color: c.frondText, fontSize: 15 * z }]}>{t("seeAll")}</Text>
      </Pressable>
    </View>
  );
}

/**
 * `dayLabel(ts)` from the design. The design also asks for a "yesterday" string that its text
 * tables don't have, so yesterday falls through to the plain date here.
 */
function dayLabel(ts: number, lang: Lang, today: string) {
  const d = new Date(ts || Date.now());
  const n = new Date();
  const k = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  if (Math.round((k(n) - k(d)) / 864e5) === 0) return today;
  try {
    return d.toLocaleDateString(lang === "ar" ? "ar-AE" : "en-GB", { day: "numeric", month: "long" });
  } catch {
    return d.toDateString();
  }
}

const styles = StyleSheet.create({
  card: { alignItems: "center", width: "100%" },
  tipIc: { alignItems: "center", justifyContent: "center", flexShrink: 0 },
  text: { flex: 1, minWidth: 0 },
  small: { fontFamily: body[400] },
  b: { fontFamily: body[600] },
  mainHit: { flex: 1, minWidth: 0 },
  main: { alignItems: "center" },
  thumb: { overflow: "hidden", flexShrink: 0 },
  all: { justifyContent: "center", paddingVertical: 10, paddingHorizontal: 4 },
  allText: { fontFamily: body[600] },
});
