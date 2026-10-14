import {
  Alexandria_500Medium,
  Alexandria_700Bold,
  Alexandria_800ExtraBold,
} from "@expo-google-fonts/alexandria";
import {
  Rubik_400Regular,
  Rubik_500Medium,
  Rubik_600SemiBold,
  Rubik_700Bold,
} from "@expo-google-fonts/rubik";

// The design loads Alexandria 500/700/800 (display) and Rubik 400/500/600 (body).
export const fontAssets = {
  Alexandria_500Medium,
  Alexandria_700Bold,
  Alexandria_800ExtraBold,
  Rubik_400Regular,
  Rubik_500Medium,
  Rubik_600SemiBold,
  Rubik_700Bold,
};

/** --display: headings, brand, big numbers. */
export const display = {
  500: "Alexandria_500Medium",
  700: "Alexandria_700Bold",
  800: "Alexandria_800ExtraBold",
} as const;

/** --body: everything else. 700 is used for a few bold labels (the browser fakes it in the design). */
export const body = {
  400: "Rubik_400Regular",
  500: "Rubik_500Medium",
  600: "Rubik_600SemiBold",
  700: "Rubik_700Bold",
} as const;

/** CSS letter-spacing in em -> React Native points. */
export const em = (value: number, fontSize: number) => value * fontSize;
