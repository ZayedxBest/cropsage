import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";

import { TabBar } from "@/components/TabBar";
import { route } from "@/lib/nav";
import { useSession } from "@/state/session";

export default function TabsLayout() {
  // Every launch opens on the splash (`go("splash")` in the design).
  const splashShown = useSession((s) => s.splashShown);
  if (!splashShown) return <Redirect href={route("/splash")} />;

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: "none" }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
