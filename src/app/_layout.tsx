import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { View } from "react-native";

import { Iris } from "@/components/Iris";
import { MockBadge } from "@/components/MockBadge";
import { Toast } from "@/components/ui/Toast";
import { startSync } from "@/lib/sync";
import { useChecks } from "@/state/checks";
import { useOnboarded } from "@/state/onboarded";
import { useProfile } from "@/state/profile";
import { useSettings } from "@/state/settings";
import { useHydrated } from "@/state/storage";
import { useTheme } from "@/theme";
import { fontAssets } from "@/theme/fonts";

SplashScreen.preventAutoHideAsync().catch(() => {});

const SAVED = [useSettings, useProfile, useChecks, useOnboarded];

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const hydrated = useHydrated(SAVED);
  const ready = (fontsLoaded || !!fontError) && hydrated;
  const { c, dark } = useTheme();

  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => {});
    // Register this phone if needed and catch up with the server, in the background.
    startSync();
  }, [ready]);

  if (!ready) return null;

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <StatusBar style={dark ? "light" : "dark"} />
      {/* Screens swap instantly in the design, so no push animation. */}
      <Stack screenOptions={{ headerShown: false, animation: "none", contentStyle: { backgroundColor: c.paper } }} />
      <Iris />
      <Toast />
      <MockBadge />
    </View>
  );
}
