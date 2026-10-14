import * as Haptics from "expo-haptics";

import { useSettings } from "@/state/settings";

/**
 * The design's `buzz(pattern)` (navigator.vibrate) mapped onto expo-haptics.
 * - short taps (<= 6ms): selection tick
 * - taps (8–10ms): light impact
 * - patterns like [12,40,20]: success
 * - the shake pattern [6,30,6]: error
 */
export function buzz(pattern: number | number[]) {
  if (!useSettings.getState().haptics) return;
  let p: Promise<void>;
  if (Array.isArray(pattern)) {
    p =
      pattern[0] <= 6
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else if (pattern <= 6) {
    p = Haptics.selectionAsync();
  } else {
    p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
  p.catch(() => {});
}
