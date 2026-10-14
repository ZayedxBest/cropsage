import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { StarIcon } from "./icons";

/** sparksHTML(): five stars that fly out from the middle. */
export const SPARKS_SMALL: [number, number][] = [[-38, -30], [40, -26], [-30, 22], [36, 26], [0, -44]];

type Props = {
  /** Change to fire a burst; 0 means never fired. */
  burst: number;
  offsets?: [number, number][];
  size?: number;
  /** Vertical anchor of the burst within the parent (`top:40%` by default). */
  top?: `${number}%`;
  /** Colour per star index; amber by default. */
  colorAt?: (i: number) => string;
};

/** `.spark` + `.burst`: stars burst outward, spin a little and fade (720ms). */
export function Sparks({ burst, offsets = SPARKS_SMALL, size = 16, top = "40%", colorAt }: Props) {
  const { c, reduceMotion } = useTheme();
  if (!burst || reduceMotion) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.layer]}>
      {offsets.map(([x, y], i) => (
        <Animated.View
          key={`${burst}-${i}`}
          style={[
            styles.spark,
            { top, width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 },
            {
              animationName: {
                "0%": { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.2 }, { rotate: "0deg" }] },
                "25%": { opacity: 1 },
                "100%": { opacity: 0, transform: [{ translateX: x }, { translateY: y }, { scale: 1.1 }, { rotate: "70deg" }] },
              },
              animationDuration: "720ms",
              animationTimingFunction: css.ease,
              animationFillMode: "forwards",
            },
          ]}
        >
          <StarIcon size={size} color={colorAt ? colorAt(i) : c.amber} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { zIndex: 2, overflow: "visible" },
  spark: { position: "absolute", left: "50%", opacity: 0 },
});
