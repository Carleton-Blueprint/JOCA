import * as React from "react";
import { toast } from "sonner";

const STORAGE_KEY = "joca:saved-events";
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]"; // storage blocked
  }
}

/** localStorage can hold anything, so keep only an array of strings. */
function parse(raw: string): Set<string> {
  try {
    const value: unknown = JSON.parse(raw);
    return new Set(
      Array.isArray(value) ? value.filter((id) => typeof id === "string") : [],
    );
  } catch {
    return new Set();
  }
}

/** Events this browser has saved. No account needed. */
export function useSavedEvents() {
  const raw = React.useSyncExternalStore(subscribe, read, () => "[]");
  const savedIds = React.useMemo(() => parse(raw), [raw]);

  const toggleSaved = (id: string) => {
    const next = parse(read());
    if (!next.delete(id)) next.add(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      toast.error("This browser would not save the event.");
      return;
    }
    listeners.forEach((notify) => notify());
  };

  return { savedIds, toggleSaved };
}
