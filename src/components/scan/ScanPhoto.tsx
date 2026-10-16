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
  /** Show this photo instead of the current scan's (a saved check). Null means the drawn stand-in. */
  uri?: string | null;
  children?: ReactNode;
};

/** `.photo`: the farmer's photo (or the sample), growing taller while it is scanned (560ms, drawer curve). */
export function ScanPhoto({ kind, height, rings, uri, children }: Props) {
  const { t, reduceMotion } = useTheme();
  const scanPhoto = useSession((s) => s.photo);
  const photo = uri === undefined ? scanPhoto : uri;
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
