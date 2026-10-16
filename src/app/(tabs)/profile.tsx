import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CropEditor, ToggleChips } from "@/components/CropEditor";
import { Expert } from "@/components/Expert";
import { ChevIcon, SettingsSunIcon } from "@/components/icons";
import { NAV_PAD } from "@/components/TabBar";
import { buzz } from "@/lib/haptics";
import { getRecoveryCode } from "@/lib/api";
import { route } from "@/lib/nav";
import { useChecks } from "@/state/checks";
import { useProfile, type FarmType } from "@/state/profile";
import { body, display, em, useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { center, row, start } from "@/theme/rtl";

const FARMS: FarmType[] = ["greenhouse", "field", "garden"];

export default function Profile() {
  const { c, t, rtl, z } = useTheme();
  const insets = useSafeAreaInsets();
  const checks = useChecks((s) => s.checks);
  const profile = useProfile();

  const nLeaf = checks.filter((ch) => ch.kind !== "field").length;
  const nWeed = checks.filter((ch) => ch.kind === "field").length;
  const name = profile.name.trim();
  const initials = name
    ? name
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "";

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: NAV_PAD * z + insets.bottom }}>
        <View style={styles.head}>
          <Text
            accessibilityRole="header"
            style={[styles.title, start(rtl), { color: c.ink, fontSize: 34 * z, lineHeight: 34 * z * 1.05, letterSpacing: em(-0.025, 34 * z) }]}
          >
            {t("navProfile")}
          </Text>
        </View>

        {/* .prof-card */}
        <View style={[styles.card, row(rtl), { backgroundColor: c.frond }]}>
          <View style={[styles.avatar, { width: 72 * z, height: 72 * z, borderRadius: 36 * z, backgroundColor: c.amber }]} accessibilityElementsHidden>
            {initials ? (
              <Text style={[styles.initials, { color: c.kInk, fontSize: 28 * z }]}>{initials}</Text>
            ) : (
              <View style={{ marginTop: 10 * z }}>
                <Expert kind="hat" size={64 * z} />
              </View>
            )}
          </View>
          <View style={styles.cardText}>
            <Text style={[styles.profName, start(rtl), { fontSize: 24 * z, lineHeight: 24 * z * 1.1, letterSpacing: em(-0.02, 24 * z) }]}>
              {name || t("farmerDefault")}
            </Text>
            <Text style={[styles.profFarm, start(rtl), { fontSize: 18 * z }]}>{profile.farm || t("farmDefault")}</Text>
          </View>
        </View>

        <View style={[styles.stats, row(rtl)]}>
          <Stat n={checks.length} label={t("statChecks")} />
          <Stat n={nLeaf} label={t("statLeaf")} />
          <Stat n={nWeed} label={t("statWeed")} />
        </View>

        <Group title={t("aboutYou")}>
          <Field label={t("yourName")} value={profile.name} placeholder={t("namePh")} onChange={(name) => profile.update({ name })} autoComplete="name" />
          <Field label={t("yourFarm")} value={profile.farm} placeholder={t("farmPh")} onChange={(farm) => profile.update({ farm })} />
        </Group>

        <Group title={t("whatGrow")}>
          <CropEditor />
        </Group>

        <Group title={t("ob2Title")}>
          <ToggleChips
            items={FARMS.map((v) => ({ key: v, label: t(`farm_${v}`), on: profile.farmTypes.includes(v) }))}
            onToggle={(k) => {
              profile.toggleFarmType(k as FarmType);
              buzz(6);
            }}
          />
          <View style={{ marginTop: 12 }}>
            <Field
              label={t("obOtherFarm")}
              value={profile.farmOther}
              placeholder={t("obOtherFarmPh")}
              onChange={(farmOther) => profile.update({ farmOther })}
            />
          </View>
        </Group>

        <Group title={t("recoveryCode")}>
          <RecoveryCode />
        </Group>

        <View style={styles.group}>
          <LinkRow label={t("settings")} onPress={() => router.push(route("/settings"))} />
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  const { c, rtl, z } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: c.film }]}>
      <Text style={[styles.statB, { color: c.frondText, fontSize: 28 * z, lineHeight: 28 * z }]}>{n}</Text>
      <Text style={[styles.statSmall, center(rtl), { color: c.muted, fontSize: 13 * z }]}>{label}</Text>
    </View>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const { c, rtl, z } = useTheme();
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.groupH, start(rtl), { color: c.muted, fontSize: 15 * z }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

type FieldProps = {
  label: string;
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
  autoComplete?: "name";
};

/** `.field-row`: a label over a rounded text field that turns green when focused. */
function Field({ label, value, placeholder, onChange, autoComplete }: FieldProps) {
  const { c, rtl, z } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, start(rtl), { color: c.ink, fontSize: 15 * z }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        autoComplete={autoComplete}
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          start(rtl),
          {
            minHeight: 54 * z,
            fontSize: 17 * z,
            color: c.ink,
            backgroundColor: c.paper,
            borderColor: focused ? c.frond : c.line,
            boxShadow: focused ? "0 0 0 4px rgba(63,107,42,0.18)" : "none",
          },
        ]}
      />
    </View>
  );
}

/** `.link-row`: a full-width row button with an icon and a chevron. */
/** The recovery code that brings this farm's checks back on a new phone, with a Copy button. */
function RecoveryCode() {
  const { c, t, rtl, z } = useTheme();
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    // The code is made when the phone first registers, which may still be happening.
    const load = () => getRecoveryCode().then((v) => alive && setCode(v));
    load();
    const id = setInterval(() => !code && load(), 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [code]);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  if (!code) return null;
  return (
    <View style={[styles.codeCard, { backgroundColor: c.film }]}>
      {/* The code is Latin letters and digits in both languages, so it always reads left to right on one line. */}
      <Text
        selectable
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={[styles.code, { color: c.ink, fontSize: 22 * z }]}
        accessibilityLabel={code.split("").join(" ")}
      >
        {code}
      </Text>
      <View style={[styles.codeRow, row(rtl)]}>
        <Text style={[styles.codeSub, start(rtl), { color: c.muted, fontSize: 14 * z }]}>{t("recoverySub")}</Text>
        <Pressable
          onPress={async () => {
            await Clipboard.setStringAsync(code);
            setCopied(true);
            buzz(6);
          }}
          accessibilityRole="button"
          style={[styles.copyBtn, { borderColor: c.line, backgroundColor: c.paper, minHeight: 46 * z }]}
        >
          <Text style={{ color: c.ink, fontFamily: body[600], fontSize: 15 * z }}>{copied ? t("copied") : t("copy")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function LinkRow({ label, onPress }: { label: string; onPress: () => void }) {
  const { c, rtl, z, reduceMotion } = useTheme();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable onPress={onPress} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} accessibilityRole="button">
      <Animated.View
        style={[
          styles.link,
          row(rtl),
          { minHeight: 64 * z, backgroundColor: c.film },
          {
            transform: [{ scale: pressed ? 0.98 : 1 }],
            transitionProperty: "transform",
            transitionDuration: reduceMotion ? 0 : 160,
            transitionTimingFunction: css.ease,
          },
        ]}
      >
        <SettingsSunIcon size={24 * z} color={c.ink} />
        <Text style={[styles.linkText, start(rtl), { color: c.ink, fontSize: 17 * z }]}>{label}</Text>
        <ChevIcon size={20 * z} color={c.muted} flip={rtl} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { paddingTop: 26, paddingHorizontal: 20 },
  title: { fontFamily: display[800] },
  card: {
    marginTop: 16,
    marginHorizontal: 20,
    padding: 18,
    borderRadius: 26,
    alignItems: "center",
    gap: 16,
    experimental_backgroundImage: "radial-gradient(120% 120% at 90% 0%, #3A8A4C 0%, #2F7A44 50%, #296C3C 100%)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.2)",
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0,
    experimental_backgroundImage: "linear-gradient(180deg, #F5B856, #EFA83C)",
    boxShadow: "0 0 0 4px rgba(255,255,255,0.25)",
  },
  initials: { fontFamily: display[800] },
  cardText: { flex: 1, minWidth: 0 },
  profName: { fontFamily: display[800], color: "#fff" },
  profFarm: { fontFamily: body[400], color: "#fff", opacity: 0.9, marginTop: 2 },
  stats: { gap: 6, marginTop: 12, marginHorizontal: 20 },
  stat: { flex: 1, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 10, alignItems: "center" },
  statB: { fontFamily: display[800], fontVariant: ["tabular-nums"] },
  statSmall: { fontFamily: body[400], marginTop: 6 },
  group: { marginTop: 24, marginHorizontal: 20 },
  groupH: { fontFamily: body[600], marginHorizontal: 4, marginBottom: 8 },
  field: { marginBottom: 12 },
  fieldLabel: { fontFamily: body[600], marginHorizontal: 4, marginBottom: 6 },
  input: { borderRadius: 16, borderWidth: 2, paddingHorizontal: 16, fontFamily: body[400] },
  link: { alignItems: "center", gap: 14, borderRadius: 20, paddingHorizontal: 18 },
  linkText: { flex: 1, fontFamily: body[600] },
  codeCard: { borderRadius: 20, padding: 16, gap: 12 },
  codeRow: { alignItems: "center", gap: 12 },
  code: { fontFamily: display[700], letterSpacing: 1, textAlign: "center", writingDirection: "ltr" },
  copyBtn: { borderWidth: 2, borderRadius: 14, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  codeSub: { flex: 1, fontFamily: body[400] },
});
