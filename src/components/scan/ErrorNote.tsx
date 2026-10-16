import { StyleSheet, Text, View } from "react-native";

import { body, useTheme } from "@/theme";
import { start } from "@/theme/rtl";
import { Btn } from "../ui/Button";

/** A failed request inside a status block: the message and a "Try again" key. */
export function ErrorNote({ message, color, onRetry }: { message: string; color: string; onRetry: () => void }) {
  const { t, rtl, z } = useTheme();
  return (
    <View style={styles.wrap} accessibilityLiveRegion="assertive">
      <Text style={[styles.text, start(rtl), { color, fontSize: 18 * z, lineHeight: 18 * z * 1.45 }]}>{message}</Text>
      <Btn variant="dark" label={t("tryAgain")} onPress={onRetry} style={styles.btn} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 16, gap: 16 },
  text: { fontFamily: body[500] },
  btn: { marginBottom: 3 },
});
