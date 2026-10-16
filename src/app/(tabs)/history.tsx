import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Expert } from "@/components/Expert";
import { ChevIcon } from "@/components/icons";
import { CheckThumb } from "@/components/CheckThumb";
import { NAV_PAD } from "@/components/TabBar";
import { Btn } from "@/components/ui/Button";
import { dayLabel } from "@/lib/dates";
import { buzz } from "@/lib/haptics";
import { checkTitle } from "@/lib/checkText";
import { openCheck, startScan } from "@/lib/nav";
import { useChecks, type Check } from "@/state/checks";
import { useSession } from "@/state/session";
import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center, row, start } from "@/theme/rtl";

type Filter = "all" | "leaf" | "field";
const FILTERS: [Filter, "fAll" | "fLeaf" | "fWeed"][] = [
  ["all", "fAll"],
  ["leaf", "fLeaf"],
  ["field", "fWeed"],
];

// @keyframes rowIn
const rowIn = { from: { opacity: 0, transform: [{ translateY: 10 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

export default function History() {
  const { c, t, lang, rtl, z } = useTheme();
  const insets = useSafeAreaInsets();
  const checks = useChecks((s) => s.checks);
  const f = useSession((s) => s.hFilter);
  // Rows replay their entrance whenever the page is shown or the filter changes.
  const [visit, setVisit] = useState(0);
  useFocusEffect(useCallback(() => setVisit((n) => n + 1), []));

  const list = checks.filter((ch) => f === "all" || (f === "leaf" ? ch.kind !== "field" : ch.kind === "field"));
  const groups: { lab: string; items: Check[] }[] = [];
  for (const ch of list) {
    const lab = dayLabel(ch.ts, lang, t("today"));
    let g = groups.find((x) => x.lab === lab);
    if (!g) groups.push((g = { lab, items: [] }));
    g.items.push(ch);
  }
  let d = 0;

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: NAV_PAD * z + insets.bottom }}>
        <View style={styles.head}>
          <Text
            accessibilityRole="header"
            style={[styles.title, start(rtl), { color: c.ink, fontSize: 34 * z, lineHeight: 34 * z * 1.05, letterSpacing: em(-0.025, 34 * z) }]}
          >
            {t("myChecks")}
          </Text>
          <Text style={[styles.sub, start(rtl), { color: c.muted, fontSize: 18 * z }]}>
            {checks.length ? t("countChecks").replace("{n}", String(checks.length)) : t("historySub")}
          </Text>
        </View>

        {checks.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.filters, row(rtl)]}
            accessibilityRole="radiogroup"
            accessibilityLabel={t("filterLabel")}
          >
            {FILTERS.map(([v, k]) => (
              <FilterChip
                key={v}
                label={t(k)}
                on={f === v}
                onPress={() => {
                  useSession.setState({ hFilter: v });
                  setVisit((n) => n + 1);
                  buzz(5);
                }}
              />
            ))}
          </ScrollView>
        )}

        {!checks.length ? (
          <Empty />
        ) : !list.length ? (
          <View style={styles.empty}>
            <Text style={[styles.emptyP, center(rtl), { color: c.muted, fontSize: 18 * z }]}>{t("emptyFilter")}</Text>
          </View>
        ) : (
          groups.map((g) => (
            <View key={g.lab} style={styles.day}>
              <Text accessibilityRole="header" style={[styles.dayH, start(rtl), { color: c.muted, fontSize: 15 * z }]}>
                {g.lab}
              </Text>
              {g.items.map((ch, i) => (
                <HistoryRow key={`${visit}-${f}-${ch.ts}`} check={ch} first={i === 0} delay={d++ * 50} />
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function FilterChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c, z, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  const m = reduceMotion ? 0 : 1;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
    >
      <Animated.View
        style={[
          styles.chip,
          { minHeight: 44 * z, backgroundColor: on ? c.ink : c.film, boxShadow: on ? "0 3px 0 rgba(0,0,0,0.25)" : "none" },
          {
            transform: [{ scale: pressed ? 0.95 : 1 }],
            transitionProperty: ["backgroundColor", "transform"],
            transitionDuration: [200 * m, 160 * m],
            transitionTimingFunction: ["ease-out", css.ease],
          },
        ]}
      >
        <Animated.Text
          style={[
            { fontSize: 16 * z, color: on ? c.paper : c.ink, fontFamily: on ? body[600] : body[500] },
            { transitionProperty: "color", transitionDuration: 200 * m, transitionTimingFunction: "ease-out" },
          ]}
          numberOfLines={1}
        >
          {label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

function HistoryRow({ check, first, delay }: { check: Check; first: boolean; delay: number }) {
  const { c, t, lang, rtl, z, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  const field = check.kind === "field";
  return (
    <Animated.View
      style={
        reduceMotion
          ? undefined
          : { animationName: rowIn, animationDuration: "360ms", animationTimingFunction: css.ease, animationDelay: delay, animationFillMode: "both" }
      }
    >
      <Pressable
        onPress={() => openCheck(check, "history")}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        accessibilityRole="button"
      >
        <Animated.View
          style={[
            styles.hrow,
            row(rtl),
            { borderTopColor: c.line, borderTopWidth: first ? 0 : 1 },
            {
              transform: [{ scale: pressed ? 0.98 : 1 }],
              transitionProperty: "transform",
              transitionDuration: reduceMotion ? 0 : 160,
              transitionTimingFunction: css.ease,
            },
          ]}
        >
          <View style={[styles.thumb, { width: 68 * z, height: 68 * z, borderRadius: 18 * z }]}>
            <CheckThumb check={check} />
          </View>
          <View style={styles.text}>
            <Text style={[styles.b, start(rtl), { color: c.ink, fontSize: 17 * z }]}>{checkTitle(check, t, lang)}</Text>
            <View style={[styles.meta, row(rtl)]}>
              <View
                style={[
                  styles.dot,
                  field
                    ? { experimental_backgroundImage: `linear-gradient(180deg, #3D2D21 0%, ${c.soil} 60%, ${c.soilDeep} 100%)` }
                    : { backgroundColor: c.frond },
                ]}
              />
              <Text style={[styles.small, { color: c.muted, fontSize: 14 * z }]}>{t(field ? "subWeed" : "subLeaf")}</Text>
            </View>
          </View>
          <ChevIcon size={20 * z} color={c.muted} flip={rtl} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** `.empty-state`: the three experts and a nudge to start. */
function Empty() {
  const { c, t, rtl, z } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.squad, row(rtl)]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {(["sprout", "hat", "leaf"] as const).map((k, i) => (
          <View key={k} style={i ? (rtl ? { marginRight: -14 } : { marginLeft: -14 }) : null}>
            <Expert kind={k} size={76 * z} />
          </View>
        ))}
      </View>
      <Text accessibilityRole="header" style={[styles.emptyH, center(rtl), { color: c.ink, fontSize: 24 * z, letterSpacing: em(-0.02, 24 * z) }]}>
        {t("emptyTitle")}
      </Text>
      <Text style={[styles.emptyP, center(rtl), { color: c.muted, fontSize: 18 * z }]}>{t("emptySub")}</Text>
      <Btn variant="frond" inline label={t("sick")} onPress={() => startScan("leaf")} style={styles.emptyBtn} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { paddingTop: 26, paddingHorizontal: 20 },
  title: { fontFamily: display[800] },
  sub: { fontFamily: body[400], marginTop: 4 },
  filters: { gap: 8, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 4, flexGrow: 1 },
  chip: { borderRadius: 22, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  day: { paddingTop: 18, paddingHorizontal: 20 },
  dayH: { fontFamily: body[600], marginBottom: 6 },
  hrow: { alignItems: "center", gap: 14, paddingVertical: 10 },
  thumb: { overflow: "hidden", flexShrink: 0 },
  text: { flex: 1, minWidth: 0 },
  b: { fontFamily: body[600] },
  meta: { alignItems: "center", gap: 6, marginTop: 3 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  small: { fontFamily: body[400] },
  empty: { alignItems: "center", gap: 10, paddingTop: 46, paddingHorizontal: 28 },
  squad: {},
  emptyH: { fontFamily: display[800] },
  emptyP: { fontFamily: body[400], maxWidth: 300 },
  emptyBtn: { marginTop: 8, alignSelf: "center" },
});
