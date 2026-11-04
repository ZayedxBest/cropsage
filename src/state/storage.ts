import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useSyncExternalStore } from "react";
import { createJSONStorage } from "zustand/middleware";

export const jsonStorage = createJSONStorage(() => AsyncStorage);

type Persisted = {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (fn: () => void) => () => void;
  };
};

/** True once every given persisted store has loaded from the phone. Pass a stable array. */
export function useHydrated(stores: Persisted[]) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const unsubs = stores.map((s) => s.persist.onFinishHydration(onChange));
      return () => unsubs.forEach((u) => u());
    },
    [stores],
  );
  // Web pages are rendered on the server per request (SDK 58), where nothing has been loaded yet.
  return useSyncExternalStore(subscribe, () => stores.every((s) => s.persist.hasHydrated()), () => false);
}
