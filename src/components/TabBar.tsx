import type { BottomTabBarProps } from "expo-router/tabs";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { buzz } from "@/lib/haptics";
import type { StringKey } from "@/i18n";
import { body, useTheme } from "@/theme";
import { css, ease } from "@/theme/motion";
import { NavHistoryIcon, NavHomeIcon, NavProfileIcon } from "./icons";

/** Space screens leave at the bottom so content clears the bar (`.app.navpad`). */
export const NAV_PAD = 112;

const TABS: Record<string, { label: StringKey; Icon: typeof NavHomeIcon }> = {
  index: { label: "navHome", Icon: NavHomeIcon },
  history: { label: "navHistory", Icon: NavHistoryIcon },
  profile: { label: "navProfile", Icon: NavProfileIcon },
};

const IDLE = "#EFE8DF";

/** Bottom navigation: floating pill with a sliding highlight (#nav in the design). */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { c, t, rtl, highContrast, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();

  const width = Math.min(416, winW - 24);
  const tabW = (width - 12) / 3;
  const routes = state.routes.filter((r) => TABS[r.name]);
  const index = Math.max(0, routes.findIndex((r) => r.key === state.routes[state.index].key));

  // .nav-ind slides with transform 460ms cubic-bezier(.34,1.32,.64,1)
  const x = useSharedValue(index);
  useEffect(() => {
    x.value = reduceMotion ? index : withTiming(index, { duration: 460, easing: ease.slide });
  }, [index, reduceMotion, x]);
  const indStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value * tabW * (rtl ? -1 : 1) }],
  }));

  const activeColor = highContrast ? "#fff" : c.amber;
  const idleColor = highContrast ? "#fff" : IDLE;
  const fadeTo = hexToRgba(c.paper, 0);

  return (
    <>
      {/* body.nav-on::after: paper fade behind the bar */}
      <LinearGradient
        pointerEvents="none"
        colors={[fadeTo, c.paper, c.paper]}
        locations={[0, 0.55, 1]}
        style={[styles.fade, { height: 110 + insets.bottom }]}
      />
      <View
        style={[styles.nav, { bottom: 14 + insets.bottom, width, marginLeft: -width / 2 }]}
        accessibilityRole="tablist"
        accessibilityLabel={t("navMain")}
      >
        <View style={[styles.inner, { flexDirection: rtl ? "row-reverse" : "row" }]}>
          <Animated.View key={rtl ? "rtl" : "ltr"} style={[styles.ind, { width: tabW }, rtl ? { right: 6 } : { left: 6 }, indStyle]}>
            <LinearGradient colors={["#3E3226", "#30261D"]} style={StyleSheet.absoluteFill} />
            <View style={styles.indLip} />
          </Animated.View>
          {routes.map((route, i) => {
            const tab = TABS[route.name];
            const focused = i === index;
            return (
              <NavTab
                key={route.key}
                label={t(tab.label)}
                Icon={tab.Icon}
                focused={focused}
                activeColor={activeColor}
                idleColor={idleColor}
                reduceMotion={reduceMotion}
                onPress={() => {
                  const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) {
                    navigation.navigate(route.name, route.params);
                    buzz(6);
                  }
                }}
              />
            );
          })}
        </View>
      </View>
    </>
  );
}

type TabProps = {
  label: string;
  Icon: typeof NavHomeIcon;
  focused: boolean;
  activeColor: string;
  idleColor: string;
  reduceMotion: boolean;
  onPress: () => void;
};

// @keyframes navPop
const navPop = {
  "0%": { transform: [{ scale: 0.8 }, { translateY: 0 }] },
  "45%": { transform: [{ scale: 1.22 }, { translateY: -2 }] },
  "100%": { transform: [{ scale: 1 }, { translateY: 0 }] },
};

function NavTab({ label, Icon, focused, activeColor, idleColor, reduceMotion, onPress }: TabProps) {
  const [pressed, setPressed] = useState(false);
  // Re-keying the icon wrapper replays the pop animation on every tap (`.nav-tab.pop`).
  const [pops, setPops] = useState(0);

  const color = focused ? activeColor : idleColor;
  const anim = reduceMotion ? 0 : 1;

  return (
    <Pressable
      style={styles.tabHit}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={() => {
        setPops((n) => n + 1);
        onPress();
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
    >
      <Animated.View
        style={[
          styles.tab,
          { transform: [{ scale: pressed ? 0.94 : 1 }] },
          { transitionProperty: "transform", transitionDuration: 160 * anim, transitionTimingFunction: css.ease },
        ]}
      >
        <Animated.View
          key={pops}
          style={
            pops > 0 && !reduceMotion
              ? { animationName: navPop, animationDuration: "420ms", animationTimingFunction: css.pop }
              : undefined
          }
        >
          <View>
            <Animated.View style={{ opacity: focused ? 0 : 1, transitionProperty: "opacity", transitionDuration: 220 * anim }}>
              <Icon color={idleColor} />
            </Animated.View>
            <Animated.View
              style={[StyleSheet.absoluteFill, { opacity: focused ? 1 : 0, transitionProperty: "opacity", transitionDuration: 220 * anim }]}
            >
              <Icon color={activeColor} />
            </Animated.View>
          </View>
        </Animated.View>
        <Animated.Text
          style={[
            styles.label,
            { color, fontFamily: focused ? body[600] : body[500] },
            { transitionProperty: "color", transitionDuration: 220 * anim, transitionTimingFunction: "ease-out" },
          ]}
          numberOfLines={1}
        >
          {label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

function hexToRgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

const styles = StyleSheet.create({
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 7 },
  nav: { position: "absolute", zIndex: 8, left: "50%" },
  inner: {
    padding: 6,
    borderRadius: 40,
    backgroundColor: "#1B1611",
    boxShadow: "0 14px 32px rgba(20,12,5,0.30), inset 0 0 0 1px rgba(255,255,255,0.08)",
  },
  ind: {
    position: "absolute",
    top: 6,
    bottom: 6,
    borderRadius: 34,
    overflow: "hidden",
  },
  // inset 0 1px 0 rgba(255,255,255,.08)
  indLip: { position: "absolute", top: 0, left: 0, right: 0, height: 1, backgroundColor: "rgba(255,255,255,0.08)" },
  tabHit: { flex: 1, zIndex: 1 },
  tab: { minHeight: 62, borderRadius: 34, alignItems: "center", justifyContent: "center", gap: 4 },
  label: { fontSize: 13 },
});
