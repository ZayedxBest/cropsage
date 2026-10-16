import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CamIcon } from "@/components/icons";
import { Bar, BackButton, Spacer } from "@/components/ui/Bar";
import { Btn } from "@/components/ui/Button";
import { route } from "@/lib/nav";
import { useSession } from "@/state/session";
import { body, display, em, useTheme } from "@/theme";
import { start } from "@/theme/rtl";

/** `.cam`: framing guide, tips, and the take / sample buttons. */
export default function Capture() {
  const { c, t, rtl, z } = useTheme();
  const insets = useSafeAreaInsets();
  const mode = useSession((s) => s.mode);
  const setPhoto = useSession((s) => s.setPhoto);

  const toResult = () => router.push(route(mode === "leaf" ? "/result" : "/weeds"));

  // `<input type=file capture=environment>`: open the phone camera. Falls back to the photo
  // library when the camera can't be used (no permission, or no camera on an emulator).
  const take = async () => {
    let res: ImagePicker.ImagePickerResult | null = null;
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.granted) res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8, exif: false });
    } catch {}
    if (!res) {
      try {
        res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, exif: false });
      } catch {}
    }
    const uri = res && !res.canceled ? res.assets[0]?.uri : undefined;
    if (!uri) return;
    setPhoto(uri);
    toResult();
  };

  const sample = () => {
    setPhoto(null);
    toResult();
  };

  return (
    <View style={[styles.cam, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={styles.viewfinder}>
        <Text style={[styles.vfNote, rtl ? { right: 20 } : { left: 20 }, { fontSize: 14 * z }]}>{t("camera")}</Text>
        <View style={[styles.guide, { borderColor: c.amber }]} />
      </View>
      <Bar over style={{ top: insets.top }}>
        <BackButton surface="over" onPress={() => router.back()} />
        <Spacer />
      </Bar>
      <View style={styles.copy}>
        <Text
          accessibilityRole="header"
          style={[styles.h1, start(rtl), { fontSize: 30 * z, lineHeight: 30 * z * 1.1, letterSpacing: em(-0.02, 30 * z) }]}
        >
          {mode === "leaf" ? t("capLeaf") : t("capField")}
        </Text>
        <Text style={[styles.p, start(rtl), { fontSize: 18 * z }]}>{t("capTip")}</Text>
      </View>
      <View style={[styles.actions, { paddingBottom: 31 + insets.bottom }]}>
        <Btn variant="amber" label={t("take")} icon={<CamIcon size={26 * z} color={c.kInk} />} onPress={take} />
        <Btn variant="text" label={t("sample")} color={c.kWhite} onPress={sample} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cam: { flex: 1, backgroundColor: "#1D150E" },
  viewfinder: { flex: 1, minHeight: 300, alignItems: "center", justifyContent: "center" },
  vfNote: { position: "absolute", top: 84, color: "#BFB3A6", fontFamily: body[400] },
  guide: { width: "70%", maxWidth: 290, aspectRatio: 1, borderRadius: 34, borderWidth: 4, borderStyle: "dashed" },
  copy: { paddingTop: 8, paddingHorizontal: 24 },
  h1: { fontFamily: display[800], color: "#fff" },
  p: { fontFamily: body[400], color: "#D8CEC3", marginTop: 6 },
  actions: { paddingTop: 22, paddingHorizontal: 20, gap: 6 },
});
