import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CropEditor } from "@/components/CropEditor";
import { Bar, BackButton, Spacer } from "@/components/ui/Bar";
import { AaLabel, Seg } from "@/components/ui/Seg";
import { Switch } from "@/components/ui/Switch";
import { buzz } from "@/lib/haptics";
import { route } from "@/lib/nav";
import { clearAllChecks } from "@/lib/sync";
import { speak } from "@/lib/speech";
import { useChecks } from "@/state/checks";
import { useOnboarded } from "@/state/onboarded";
import { toast, useSession } from "@/state/session";
import { useSettings, type Settings as S, type TextSize, type ThemeSetting } from "@/state/settings";
import { body, display, em, useTheme } from "@/theme";
import { row, start } from "@/theme/rtl";
import type { StringKey } from "@/i18n";

export default function Settings() {
  const { c, t, rtl, z } = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const checks = useChecks((s) => s.checks);
  const [armed, setArmed] = useState(false);

  // "Tap again" disarms itself after 3 seconds.
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);

  const toggle = (k: "notify" | "haptics" | "motion" | "contrast" | "speak") => {
    settings.toggle(k);
    buzz(6);
    if (k === "speak" && !settings.speak) {
      // speak() reads the saved setting, which is now on
      setTimeout(() => speak(t("speakSample")), 0);
    }
  };

  const setVal = <K extends keyof S>(k: K, v: S[K]) => {
    settings.set(k, v);
    buzz(6);
  };

  const onClear = () => {
    if (!armed) {
      setArmed(true);
      buzz(10);
      return;
    }
    setArmed(false);
    clearAllChecks();
    toast(t("cleared"));
    buzz([12, 40, 20]);
  };

  const replayIntro = () => {
    useOnboarded.getState().setOnboarded(false);
    useSession.setState({ splashShown: false });
    router.dismissAll();
    router.replace("/splash");
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <Bar>
        <BackButton onPress={() => router.back()} />
        <Spacer />
      </Bar>
      <ScrollView contentContainerStyle={[styles.wrap, { paddingBottom: 36 + insets.bottom }]}>
        <Text accessibilityRole="header" style={[styles.title, start(rtl), { color: c.ink, fontSize: 34 * z, lineHeight: 34 * z * 1.05, letterSpacing: em(-0.025, 34 * z) }]}>
          {t("settings")}
        </Text>

        <Group title={t("general")}>
          <Card>
            <StackRow first title={t("set_lang")}>
              <Seg
                sliding
                value={settings.lang}
                label={t("set_lang")}
                onChange={(v) => setVal("lang", v)}
                options={[
                  { value: "en", label: "English", a11y: "English" },
                  { value: "ar", label: "العربية", a11y: "العربية" },
                ]}
              />
            </StackRow>
            <StackRow title={t("set_theme")}>
              <Seg<ThemeSetting>
                value={settings.theme}
                label={t("set_theme")}
                onChange={(v) => setVal("theme", v)}
                options={[
                  { value: "system", label: t("themeSys"), a11y: t("themeSys") },
                  { value: "light", label: t("themeLight"), a11y: t("themeLight") },
                  { value: "dark", label: t("themeDark"), a11y: t("themeDark") },
                ]}
              />
            </StackRow>
            <SwitchRow k="notify" sub="notifySub" value={settings.notify} onToggle={() => toggle("notify")} />
            <SwitchRow k="haptics" sub="hapticsSub" value={settings.haptics} onToggle={() => toggle("haptics")} />
          </Card>
        </Group>

        <Group title={t("myCrops")}>
          <Card pad={16}>
            <CropEditor />
          </Card>
        </Group>

        <Group title={t("a11y")}>
          <Card>
            <StackRow first title={t("set_text")} sub={t("textSub")}>
              <Seg<TextSize>
                value={settings.text}
                label={t("set_text")}
                onChange={(v) => setVal("text", v)}
                options={([1, 2, 3] as TextSize[]).map((v) => ({
                  value: v,
                  label: <AaLabel size={[15, 20, 26][v - 1]} on={settings.text === v} />,
                  a11y: t(`ts${v}` as StringKey),
                }))}
              />
            </StackRow>
            <SwitchRow k="motion" sub="motionSub" value={settings.motion} onToggle={() => toggle("motion")} />
            <SwitchRow k="contrast" sub="contrastSub" value={settings.contrast} onToggle={() => toggle("contrast")} />
            <SwitchRow k="speak" sub="speakSub" value={settings.speak} onToggle={() => toggle("speak")} />
            {settings.speak && (
              <Row>
                <View style={styles.text}>
                  <Text style={[styles.small, start(rtl), { color: c.muted, fontSize: 14 * z }]}>{t("speakHint")}</Text>
                </View>
                <SetBtn label={t("speakTest")} onPress={() => speak(t("speakSample"))} />
              </Row>
            )}
          </Card>
        </Group>

        <Group title={t("dataH")}>
          <Card>
            <Row first>
              <RowText title={t("set_clear")} sub={checks.length ? t("clearSub") : t("nothingToClear")} />
              <SetBtn
                label={armed ? t("clearConfirm") : t("clearBtn")}
                danger
                armed={armed}
                disabled={!checks.length}
                onPress={onClear}
              />
            </Row>
            <Row>
              <RowText title={t("restoreTitle")} />
              <SetBtn label={t("restoreBtn")} onPress={() => router.push(route("/restore"))} />
            </Row>
          </Card>
        </Group>

        <Card style={{ marginTop: 12 }}>
          <Row first>
            <RowText title={t("replayIntro")} />
            <SetBtn label={t("replayBtn")} onPress={replayIntro} />
          </Row>
        </Card>

        <Text style={[styles.about, start(rtl), { color: c.muted, fontSize: 15 * z }]}>{t("aboutText")}</Text>
      </ScrollView>
    </View>
  );
}

type SwitchKey = "notify" | "haptics" | "motion" | "contrast" | "speak";

function SwitchRow({ k, sub, value, onToggle }: { k: SwitchKey; sub: StringKey; value: boolean; onToggle: () => void }) {
  const { t } = useTheme();
  return (
    <Row>
      <RowText title={t(`set_${k}`)} sub={t(sub)} />
      <Switch value={value} onChange={onToggle} label={t(`set_${k}`)} />
    </Row>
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

function Card({ children, pad, style }: { children: ReactNode; pad?: number; style?: object }) {
  const { c } = useTheme();
  return <View style={[styles.card, { backgroundColor: c.film }, pad ? { padding: pad } : null, style]}>{children}</View>;
}

/** `.set-row`: a hairline on top of every row except the first in its card. */
function Row({ children, first }: { children: ReactNode; first?: boolean }) {
  const { c, rtl } = useTheme();
  return <View style={[styles.row, row(rtl), { borderTopColor: c.line }, first && styles.first]}>{children}</View>;
}

function StackRow({ title, sub, children, first }: { title: string; sub?: string; children: ReactNode; first?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.row, styles.stack, { borderTopColor: c.line }, first && styles.first]}>
      <RowText title={title} sub={sub} />
      {children}
    </View>
  );
}

function RowText({ title, sub }: { title: string; sub?: string }) {
  const { c, rtl, z } = useTheme();
  return (
    <View style={styles.text}>
      <Text style={[styles.b, start(rtl), { color: c.ink, fontSize: 17 * z }]}>{title}</Text>
      {sub ? <Text style={[styles.small, start(rtl), { color: c.muted, fontSize: 14 * z, marginTop: 2 }]}>{sub}</Text> : null}
    </View>
  );
}

/** `.set-btn`, with the danger and armed looks. */
function SetBtn({ label, onPress, danger, armed, disabled }: { label: string; onPress: () => void; danger?: boolean; armed?: boolean; disabled?: boolean }) {
  const { c, z } = useTheme();
  const border = danger ? c.brick : c.line;
  const fg = armed ? "#fff" : danger ? c.brick : c.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}>
      <View
        style={[
          styles.setBtn,
          { minHeight: 46 * z, borderColor: border, backgroundColor: armed ? c.brick : c.paper, opacity: disabled ? 0.4 : 1 },
        ]}
      >
        <Text style={{ color: fg, fontFamily: body[600], fontSize: 15 * z }}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  wrap: { paddingTop: 4, paddingHorizontal: 20 },
  title: { fontFamily: display[800] },
  group: { marginTop: 26 },
  groupH: { fontFamily: body[600], marginHorizontal: 4, marginBottom: 8 },
  card: { borderRadius: 22, paddingVertical: 2, paddingHorizontal: 16, overflow: "hidden" },
  row: { alignItems: "center", gap: 14, paddingVertical: 14, borderTopWidth: 1 },
  first: { borderTopWidth: 0 },
  stack: { flexDirection: "column", alignItems: "stretch", gap: 10 },
  text: { flex: 1, minWidth: 0 },
  b: { fontFamily: body[600] },
  small: { fontFamily: body[400] },
  setBtn: { borderWidth: 2, borderRadius: 14, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  about: { fontFamily: body[400], paddingTop: 12, paddingHorizontal: 4 },
});
