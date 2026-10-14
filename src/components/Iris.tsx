import { useEffect } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useSession } from "@/state/session";
import { ease } from "@/theme/motion";

/** Time after the iris starts when the next screen should appear (setTimeout 470 in the design). */
export const IRIS_SWAP_MS = 470;

/**
 * `.iris`: a dark circle that grows from the pressed button to cover the screen,
 * then fades once the camera screen is showing. Rendered once in the root layout.
 */
export function Iris() {
  const iris = useSession((s) => s.iris);
  const clearIris = useSession((s) => s.clearIris);
  const { width, height } = useWindowDimensions();
  const scale = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!iris) return;
    const far = Math.hypot(Math.max(iris.x, width - iris.x), Math.max(iris.y, height - iris.y));
    scale.value = 0;
    opacity.value = 1;
    scale.value = withTiming(far / 30 + 1, { duration: 520, easing: ease.iris });
    opacity.value = withDelay(
      IRIS_SWAP_MS,
      withTiming(0, { duration: 220 }, (done) => {
        if (done) scheduleOnRN(clearIris);
      }),
    );
  }, [iris, width, height, scale, opacity, clearIris]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!iris) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.iris, { left: iris.x - 30, top: iris.y - 30 }, style]}
    />
  );
}

const styles = StyleSheet.create({
  iris: {
    position: "absolute",
    zIndex: 30,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#1D150E",
  },
});
