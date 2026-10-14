import { useEffect, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { useTheme } from "@/theme";
import { ease } from "@/theme/motion";

type Props = {
  /** Change this number to replay the entrance. */
  play: number;
  delay: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** `.enter-home > *`: fade up 18px over 520ms with --ease, staggered by `delay`. */
export function Enter({ play, delay, style, children }: Props) {
  const { reduceMotion } = useTheme();
  const p = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      p.value = 1;
      return;
    }
    p.value = 0;
    p.value = withDelay(delay, withTiming(1, { duration: 520, easing: ease.ease }));
  }, [play, delay, reduceMotion, p]);

  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 18 }],
  }));

  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
