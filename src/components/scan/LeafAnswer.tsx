import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Btn } from "@/components/ui/Button";
import { Sheet, SheetP, SheetTitle } from "@/components/ui/Sheet";
import { disease, metaLine } from "@/i18n/format";
import type { FirstAnswer } from "@/lib/types";
import { useTheme } from "@/theme";
import { Fine, Lead, Meta, BigName, Verdict } from "./Verdict";

type Props = {
  answer: FirstAnswer;
  /** "Get a second opinion": start the expert debate on this photo. */
  onSecond: () => void;
  /** Not recognized: offer a retake (left out when there is nothing to retake). */
  onRetake?: () => void;
  bottomInset: number;
  /** Fill the rest of the screen (the Crop Disease result) or sit in a list (a CropSager capture). */
  fill?: boolean;
  rise?: boolean;
};

/** The base model's first answer: the amber result card, and the "What should I do?" sheet. */
export function LeafAnswer({ answer, onSecond, onRetake, bottomInset, fill = true, rise = true }: Props) {
  const { c, t, lang } = useTheme();
  const [sheet, setSheet] = useState(false);
  const second = () => {
    setSheet(false);
    onSecond();
  };

  if (!answer.recognized) {
    // The base model didn't recognize the photo (not a leaf, or not a class we know).
    return (
      <Verdict tone="amber" fill={fill} rise={rise}>
        <Meta color={c.kInk}>{t("unrecognized")}</Meta>
        {onRetake && (
          <View style={[styles.actions, { paddingBottom: bottomInset }]}>
            <Btn variant="dark" label={t("retake")} onPress={onRetake} />
          </View>
        )}
      </Verdict>
    );
  }
  return (
    <>
      <Verdict tone="amber" fill={fill} rise={rise}>
        <Lead color={c.kInk}>{t("looksLike")}</Lead>
        <BigName color={c.kInk}>{disease(lang, answer.diseaseId)}</BigName>
        <Meta color={c.kInk}>{metaLine(t, lang, answer.diseaseId, answer.sureness)}</Meta>
        <View style={[styles.actions, { paddingBottom: bottomInset }]}>
          <Btn variant="dark" label={t("second")} sub={t("secondSub")} onPress={second} />
          <Btn variant="line" label={t("whatDo")} color={c.kInk} onPress={() => setSheet(true)} />
          <Fine color={c.kInk}>{t("agro")}</Fine>
        </View>
      </Verdict>
      <Sheet visible={sheet} onClose={() => setSheet(false)}>
        <SheetTitle>{t("whatDoTitle")}</SheetTitle>
        <SheetP>{t("whatDo1")}</SheetP>
        <SheetP>{t("whatDo2")}</SheetP>
        <View style={styles.sheetBtns}>
          <Btn variant="dark" label={t("second")} onPress={second} />
          <Btn variant="line" label={t("close")} color={c.ink} onPress={() => setSheet(false)} />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 10, marginTop: "auto", paddingTop: 24 },
  sheetBtns: { gap: 8, marginTop: 8 },
});
