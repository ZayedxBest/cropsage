import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Enter } from "@/components/Enter";
import { HomeBar } from "@/components/home/HomeBar";
import { LastCard } from "@/components/home/LastCard";
import { Lens } from "@/components/home/Lens";
import { ModeSwitch } from "@/components/home/ModeSwitch";
import { PendingBanner } from "@/components/home/PendingBanner";
import { ShootButton } from "@/components/home/ShootButton";
import { IRIS_SWAP_MS } from "@/components/Iris";
import { NAV_PAD } from "@/components/TabBar";
import { buzz } from "@/lib/haptics";
import { route } from "@/lib/nav";
import { firstName, useProfile } from "@/state/profile";
import { useSession, type HomeMode } from "@/state/session";
import { body, display, em, useTheme } from "@/theme";
import { start } from "@/theme/rtl";

// The lens brackets keep turning the same way across visits, like the design's `lensRot`.
let lensRot = 0;

export default function Home() {
  const { c, t, rtl, z, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const name = useProfile((s) => s.name);
  const mode = useSession((s) => s.homeMode);
  const setHomeMode = useSession((s) => s.setHomeMode);
  const setMode = useSession((s) => s.setMode);
  const startIris = useSession((s) => s.startIris);

  const [rot, setRot] = useState(lensRot);
  const [bump, setBump] = useState(0);
  const [enter, setEnter] = useState(0);
  const shootRef = useRef<ViewInstance>(null);
  const swipeX = useRef<number | null>(null);

  // @media (max-height:760px), measured in CSS pixels (zoom shrinks the viewport)
  const compact = H / z <= 760;

  // .enter-home replays every time Home is shown
  useFocusEffect(useCallback(() => setEnter((n) => n + 1), []));

  const changeMode = (m: HomeMode) => {
    if (m === mode) return;
    setHomeMode(m);
    buzz(8);
    lensRot += m === "weed" ? 90 : -90;
    setRot(lensRot);
    setBump((n) => n + 1);
  };

  const shoot = () => {
    setMode(mode === "weed" ? "weed" : "leaf");
    buzz(10);
    const node = shootRef.current;
    if (reduceMotion || !node) {
      router.push("/capture");
      return;
    }
    node.measureInWindow((x, y, w, h) => {
      startIris(x + w / 2, y + h / 2);
      setTimeout(() => router.push("/capture"), IRIS_SWAP_MS);
    });
  };

  const hour = new Date().getHours();
  const greet = t(hour < 12 ? "gMorning" : hour < 17 ? "gAfternoon" : "gEvening");
  const nm = firstName(name);
  // .home5 .greet h1{font-size:clamp(24px,7vw,30px)}
  const h1 = (compact ? 24 : Math.min(30, Math.max(24, 0.07 * W))) * z;
  const gap = (compact ? 10 : 12) * z;

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top, paddingBottom: NAV_PAD * z + insets.bottom }]}>
      <HomeBar />
      <PendingBanner />
      <View style={[styles.main, { gap, paddingHorizontal: 20 * z, paddingBottom: 12 * z }]}>
        <Enter play={enter} delay={0} style={{ paddingTop: 2 * z }}>
          <Text
            accessibilityRole="header"
            style={[styles.h1, start(rtl), { color: c.ink, fontSize: h1, lineHeight: h1 * 1.08, letterSpacing: em(-0.025, h1) }]}
          >
            {nm ? `${greet}, ${nm}` : greet}
          </Text>
          <Text style={[styles.ask, start(rtl), { color: c.muted, fontSize: 16 * z, marginTop: 4 * z }]}>{t("homeAsk")}</Text>
        </Enter>

        <Enter play={enter} delay={70}>
          <ModeSwitch mode={mode} onChange={changeMode} onRover={() => router.push(route("/rover"))} />
        </Enter>

        <Enter play={enter} delay={140} style={styles.grow}>
          <View
            style={styles.grow}
            onTouchStart={(e) => {
              swipeX.current = e.nativeEvent.pageX;
            }}
            onTouchEnd={(e) => {
              if (swipeX.current === null) return;
              const dx = e.nativeEvent.pageX - swipeX.current;
              swipeX.current = null;
              if (Math.abs(dx) < 40) return;
              changeMode(dx < 0 !== rtl ? "weed" : "leaf");
            }}
          >
            <Lens mode={mode} compact={compact} rotation={rot} />
          </View>
        </Enter>

        <Enter play={enter} delay={210}>
          <ShootButton ref={shootRef} mode={mode} compact={compact} bump={bump} onPress={shoot} />
        </Enter>

        <LastCard />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  main: { flex: 1 },
  grow: { flex: 1, minHeight: 0 },
  h1: { fontFamily: display[800] },
  ask: { fontFamily: body[400] },
});
