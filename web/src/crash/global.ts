// Crashes outside React's drawing (D13 O2, phase 11): an uncaught error or
// an unhandled promise. They show the same panel, in place of the page,
// until the next page opens (main.tsx clears it on navigation).
import { useSyncExternalStore } from "react";
import type { CrashKind } from "./report";

export interface GlobalCrash {
  error: unknown;
  kind: CrashKind;
}

let current: GlobalCrash | null = null;
const listeners = new Set<() => void>();

function set(next: GlobalCrash | null): void {
  current = next;
  for (const l of listeners) l();
}

export function clearGlobalCrash(): void {
  if (current !== null) set(null);
}

export function useGlobalCrash(): GlobalCrash | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

/** Listens for crashes on the window; returns the function that stops it. */
export function installCrashListeners(target: Window = window): () => void {
  const onError = (event: ErrorEvent) => {
    // Only our own code: browser extensions' scripts and the browser's own
    // notices (which carry no error object) aren't the app's crashes.
    if (!(event.error instanceof Error)) return;
    if (event.filename !== "" && !event.filename.startsWith(target.location.origin)) return;
    if (current === null) set({ error: event.error, kind: "script" });
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    if (current === null) set({ error: event.reason, kind: "promise" });
  };
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
  };
}
