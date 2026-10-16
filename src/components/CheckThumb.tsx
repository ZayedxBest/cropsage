import { Image } from "expo-image";
import { StyleSheet } from "react-native";

import type { Check } from "@/state/checks";
import { FieldPhoto, LeafPhoto } from "./photos";

/** A saved check's photo: the copy kept on this phone, else the server's link, else the drawn stand-in. */
export function CheckThumb({ check }: { check: Check }) {
  const uri = check.photoUri ?? check.photoUrl;
  if (uri) return <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />;
  return check.kind === "field" ? <FieldPhoto /> : <LeafPhoto />;
}
