import * as Speech from "expo-speech";

import { useSettings } from "@/state/settings";

/** The design's `speak(text)`: reads a result aloud when "Read answers aloud" is on. */
export function speak(text: string) {
  const { speak: on, lang } = useSettings.getState();
  if (!on) return;
  try {
    Speech.stop().catch(() => {});
    Speech.speak(text.replace(/\[[^\]]*\]/g, ""), { language: lang === "ar" ? "ar-SA" : "en-US", rate: 0.95 });
  } catch {}
}

export function stopSpeaking() {
  Speech.stop().catch(() => {});
}
