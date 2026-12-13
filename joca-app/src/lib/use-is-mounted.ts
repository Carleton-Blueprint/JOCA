import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False during the server render and hydration, true afterwards. */
export function useIsMounted() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
