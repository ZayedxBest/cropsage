import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Bar, BackButton, Spacer } from "@/components/ui/Bar";
import { Btn } from "@/components/ui/Button";
import { ApiError } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { buzz } from "@/lib/haptics";
import { goHome } from "@/lib/nav";
import { restoreWithCode } from "@/lib/sync";
import { toast } from "@/state/session";
import { body, display, em, useTheme } from "@/theme";
import { start } from "@/theme/rtl";

/** Restore my checks: type the recovery code from the old phone to bring its checks and profile here. */
export default function Restore() {
  const { c, t, rtl, z } = useTheme();
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy || !code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await restoreWithCode(code);
      buzz([12, 40, 20]);
      toast(t("restored"));
      goHome();
    } catch (e) {
      buzz([6, 30, 6]);
      setError(errorText(e instanceof ApiError ? e.kind : "server", t));
    } finally {
      setBusy(false);
    }
  };

  const border = error ? c.brick : focused ? c.frond : c.line;

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top }]}>
      <Bar>
        <BackButton onPress={() => router.back()} />
        <Spacer />
      </Bar>
      <ScrollView contentContainerStyle={[styles.wrap, { paddingBottom: 36 + insets.bottom }]} keyboardShouldPersistTaps="handled">
        <Text
          accessibilityRole="header"
          style={[styles.title, start(rtl), { color: c.ink, fontSize: 34 * z, lineHeight: 34 * z * 1.05, letterSpacing: em(-0.025, 34 * z) }]}
        >
          {t("restoreTitle")}
        </Text>

        <Text style={[styles.label, start(rtl), { color: c.ink, fontSize: 15 * z }]}>{t("restorePrompt")}</Text>
        <TextInput
          value={code}
          onChangeText={(v) => {
            setCode(v);
            if (error) setError(null);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={submit}
          returnKeyType="done"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={24}
          placeholder="CROP-XXXX-XXXX-XXXX"
          placeholderTextColor={c.muted}
          accessibilityLabel={t("restorePrompt")}
          style={[
            styles.input,
            { minHeight: 64 * z, fontSize: 22 * z, color: c.ink, backgroundColor: c.paper, borderColor: border, boxShadow: `0 3px 0 ${border}` },
          ]}
        />
        {error && (
          <Text accessibilityLiveRegion="assertive" style={[styles.error, start(rtl), { color: c.brick, fontSize: 16 * z }]}>
            {error}
          </Text>
        )}

        <Btn variant="frond" label={t("restoreBtn")} fontSize={20} onPress={submit} disabled={busy || !code.trim()} disabledOpacity={0.38} style={styles.btn} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  wrap: { paddingTop: 4, paddingHorizontal: 20 },
  title: { fontFamily: display[800] },
  label: { fontFamily: body[600], marginTop: 26, marginHorizontal: 4, marginBottom: 8 },
  // The code is Latin letters and digits in both languages, so it always reads left to right.
  input: { borderRadius: 20, borderWidth: 2, paddingHorizontal: 18, fontFamily: body[500], letterSpacing: 1, textAlign: "left", writingDirection: "ltr" },
  error: { fontFamily: body[500], marginTop: 10, marginHorizontal: 4 },
  btn: { marginTop: 20 },
});
