import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/state/session";
import { body, useTheme } from "@/theme";

/**
 * Development only, not in the design: a small "MOCK" pill at the top of every screen whenever the
 * server says part of it is mocked. The parts (ai, weeds, storage) are the server's own names.
 */
export function MockBadge() {
  const { c, t } = useTheme();
  const insets = useSafeAreaInsets();
  const mock = useSession((s) => s.mock);
  if (!__DEV__ || !mock) return null;

  return (
    <View pointerEvents="none" style={[styles.badge, { top: insets.top + 2, backgroundColor: c.brick }]}>
      <Text style={[styles.text, { color: c.kWhite }]}>
        {t("mockBadge")} · {mock.split(",").join(", ")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: "absolute", zIndex: 30, alignSelf: "center", paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8, opacity: 0.85 },
  // Always left to right: the part names are English identifiers from the server.
  text: { fontFamily: body[700], fontSize: 11, letterSpacing: 0.5, writingDirection: "ltr" },
});
