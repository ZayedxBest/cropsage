import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { WEEDS, type WeedId } from "@/i18n/catalog";
import type { StringKey } from "@/i18n";
import { fill } from "@/i18n/format";
import { impactText } from "@/i18n/weedImpact";
import type { Weed, WeedNote } from "@/lib/types";
import { body, display, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { row, start } from "@/theme/rtl";

/** The weed result's parts, shared by the Weeds screen and a CropSager capture. */

const boxIn = { from: { opacity: 0, transform: [{ scale: 1.35 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const badge = { from: { transform: [{ scale: 0 }] }, to: { transform: [{ scale: 1 }] } };

/** A weed's name from the catalog; the design's placeholder for the mock and older checks. */
export function weedName(label: WeedId | null, lang: "en" | "ar", t: (k: "weedName") => string) {
  return label && label in WEEDS ? WEEDS[label][lang] : t("weedName");
}

/** The weed service's picture of the plant masks, faded in under the boxes once it has loaded. */
export function WeedOverlay({ uri, onError }: { uri: string; onError?: () => void }) {
  const { reduceMotion } = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { opacity: shown ? 1 : 0, transitionProperty: "opacity", transitionDuration: reduceMotion ? 0 : 420, transitionTimingFunction: "ease-out" },
      ]}
    >
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" onLoad={() => setShown(true)} onError={onError} />
    </Animated.View>
  );
}

/** The numbered amber boxes on the photo. `seen`/`popped` drive the scan's reveal; all true for a finished result. */
export function WeedBoxes({ weeds, seen, popped, hi }: { weeds: Weed[]; seen: boolean[]; popped: boolean[]; hi: number | null }) {
  const { c, rtl, reduceMotion } = useTheme();
  const m = reduceMotion ? 0 : 1;
  return weeds.map((w, i) => {
    const on = hi === i;
    const dim = hi !== null && !on;
    return (
      <Animated.View
        key={i}
        pointerEvents="none"
        style={[
          styles.box,
          { left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%`, borderColor: c.amber, borderWidth: on ? 6 : 4 },
          {
            opacity: seen[i] ? (dim ? 0.4 : 1) : 0,
            transitionProperty: "opacity",
            transitionDuration: 160 * m,
            transitionTimingFunction: "ease-out",
          },
        ]}
      >
        <Animated.View
          key={popped[i] ? "pop" : "rest"}
          style={[StyleSheet.absoluteFill, popped[i] && !reduceMotion && { animationName: boxIn, animationDuration: "420ms", animationTimingFunction: css.pop }]}
        >
          <Animated.View
            key={rtl ? "rtl" : "ltr"}
            style={[
              styles.badge,
              rtl ? { right: -20 } : { left: -20 },
              { backgroundColor: c.amber },
              popped[i] && !reduceMotion && { animationName: badge, animationDuration: "360ms", animationDelay: 140, animationTimingFunction: css.pop, animationFillMode: "both" },
            ]}
          >
            <Text style={[styles.badgeText, { color: c.kInk }]}>{i + 1}</Text>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    );
  });
}

/** Under the name: the growth stage, then the impact sentence and its source (English marked until translated). */
function WeedDetails({ weed }: { weed: Weed }) {
  const { t, rtl, z, lang } = useTheme();
  if (!weed.label || weed.stage === undefined) return null;
  const stage = t(`stage_${weed.stage ?? "Uncertain"}` as StringKey);
  const impact = weed.impact ? impactText(weed.label, weed.stage ?? "Uncertain", weed.impact.en, lang) : null;
  const text = { color: "rgba(255,255,255,0.78)", fontSize: 15 * z, lineHeight: 21 * z };
  return (
    <View style={styles.details}>
      <Text style={[styles.detail, start(rtl), text, { fontFamily: body[600] }]}>{stage}</Text>
      {impact && weed.impact && (
        <Text style={[styles.detail, start(rtl), text]}>
          {/* An English sentence inside Arabic text: give it its own direction so it reads left to right. */}
          <Text style={!impact.translated ? { writingDirection: "ltr" } : undefined}>{impact.text}</Text>
          {!impact.translated && ` ${t("notTranslated")}`} {fill(t("sourceX"), { x: weed.impact.source })}
        </Text>
      )}
    </View>
  );
}

/** "About this result": the weed service's warnings, never hidden. */
export function About({ notes, otherNotes, hasImpact }: { notes: WeedNote[]; otherNotes: string[]; hasImpact: boolean }) {
  const { t, rtl, z, lang } = useTheme();
  // The service always sends the impact note; it only means something when a weed has an impact sentence.
  const shown = notes.filter((n) => n !== "impact_unreviewed" || hasImpact);
  if (!shown.length && !otherNotes.length) return null;
  const key: Record<WeedNote, StringKey> = { no_weeds_never: "aboutNoWeeds", misses_plants: "aboutMisses", impact_unreviewed: "aboutImpact" };
  const lines = [
    ...shown.map((n) => t(key[n])),
    // Warnings we have no wording for yet come in English.
    ...otherNotes.map((o) => (lang === "en" ? o : `${o} ${t("notTranslated")}`)),
  ];
  const text = { color: "rgba(255,255,255,0.72)", fontSize: 14 * z, lineHeight: 20 * z };
  return (
    <View style={styles.about} accessibilityRole="summary">
      <Text style={[start(rtl), text, { fontFamily: body[600], color: "rgba(255,255,255,0.88)" }]}>{t("aboutResult")}</Text>
      {lines.map((l, i) => (
        <Text key={i} style={[start(rtl), text, { fontFamily: body[400] }]}>
          {l}
        </Text>
      ))}
    </View>
  );
}

/** `.w-list`: tap a weed to highlight it on the photo. */
export function WeedList({ weeds, hi, onPick }: { weeds: Weed[]; hi: number | null; onPick: (i: number) => void }) {
  const { t, lang } = useTheme();
  return (
    <View style={styles.wList}>
      {weeds.map((w, i) => (
        <WeedRow key={i} n={i + 1} weed={w} name={weedName(w.label, lang, t)} first={i === 0} on={hi === i} onPress={() => onPick(i)} />
      ))}
    </View>
  );
}

function WeedRow({ n, weed, name, first, on, onPress }: { n: number; weed: Weed; name: string; first: boolean; on: boolean; onPress: () => void }) {
  const { c, t, rtl, z } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={weed.label ? `${t("showWeed")} ${n}, ${name}` : `${t("showWeed")} ${n}`}
    >
      <View style={[weedRowStyles.wlRow, row(rtl), first && weedRowStyles.firstRow, { minHeight: 58 * z }, weed.label && weed.stage !== undefined && styles.tallRow]}>
        <View style={[weedRowStyles.wlBadge, { backgroundColor: c.amber }]}>
          <Text style={[styles.badgeText, { color: c.kInk }]}>{n}</Text>
        </View>
        <View style={styles.rowBody}>
          <Text style={[styles.rowName, start(rtl), { color: on ? c.amber : c.kWhite, fontSize: 18 * z, fontFamily: on ? body[600] : body[400] }]}>
            {name}
          </Text>
          <WeedDetails weed={weed} />
        </View>
      </View>
    </Pressable>
  );
}

/** Row styles also used by the Weeds screen's live list while scanning. */
export const weedRowStyles = StyleSheet.create({
  wlRow: {
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.18)",
  },
  firstRow: { borderTopWidth: 0 },
  wlBadge: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  badgeText: { fontFamily: display[800], fontSize: 16 },
});

const styles = StyleSheet.create({
  box: { position: "absolute", borderRadius: 12 },
  badge: { position: "absolute", top: -20, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  badgeText: { fontFamily: display[800], fontSize: 16 },
  wList: { marginTop: 16 },
  rowBody: { flex: 1 },
  rowName: { fontFamily: body[400] },
  // a row with a stage and impact under the name: badge at the top, not centred on the paragraph
  tallRow: { alignItems: "flex-start", paddingTop: 12 },
  details: { gap: 4, paddingTop: 4, paddingBottom: 12 },
  detail: { fontFamily: body[400] },
  about: { gap: 4, marginTop: 18 },
});
