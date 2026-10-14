import { Image } from "expo-image";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { useSession } from "@/state/session";
import { useTheme } from "@/theme";
import { css } from "@/theme/motion";
import { FieldPhoto, LeafPhoto } from "../photos";

type Props = {
  kind: "leaf" | "field";
  height: number;
  /** Leaf rings that are showing (only for the sample photo). */
  rings?: boolean[];
  children?: ReactNode;
};

/** `.photo`: the farmer's photo (or the sample), growing taller while it is scanned (560ms, drawer curve). */
export function ScanPhoto({ kind, height, rings, children }: Props) {
  const { t, reduceMotion } = useTheme();
  const photo = useSession((s) => s.photo);
  return (
    <Animated.View
      style={[
        styles.photo,
        {
          height,
          transitionProperty: "height",
          transitionDuration: reduceMotion ? 0 : 560,
          transitionTimingFunction: css.drawer,
        },
      ]}
      accessibilityRole="image"
      accessibilityLabel={t("yourPhoto")}
    >
      {photo ? (
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <View style={StyleSheet.absoluteFill}>{kind === "field" ? <FieldPhoto /> : <LeafPhoto rings={rings} />}</View>
      )}
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  photo: { position: "relative", backgroundColor: "#2F4A26", overflow: "hidden" },
});
