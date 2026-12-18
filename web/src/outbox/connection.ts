// Whether the app can reach the server (phase 26). The browser's own "online" flag says only
// that there is a network, not that the server answers (a hotel's sign-in page, a dead
// connection), so a request that fails on the network also counts, until one gets through or
// the browser says the network came back.
import { useSyncExternalStore } from "react";

let failed = false;
const listeners = new Set<() => void>();

function tell(): void {
  for (const listener of listeners) listener();
}

/** A request failed on the network: the server can't be reached. */
export function noteNetworkFailure(): void {
  if (failed) return;
  failed = true;
  tell();
}

/** A request got through. */
export function noteNetworkSuccess(): void {
  if (!failed) return;
  failed = false;
  tell();
}

/** Whether a failure is the network's (a dropped connection) and not an answer from the API. */
export function isNetworkFailure(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof DOMException &&
      (error.name === "AbortError" || error.name === "TimeoutError"))
  );
}

export function isOnline(): boolean {
  return navigator.onLine && !failed;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    failed = false; // the browser says the network is back: try again and see
    tell();
  });
  window.addEventListener("offline", tell);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True while the server can be reached. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline, () => true);
}

/** Runs `run` each time the network may be back: the browser says so, or the tab returns. */
export function onReturn(run: () => void): () => void {
  const visible = () => {
    if (document.visibilityState === "visible") run();
  };
  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", visible);
  return () => {
    window.removeEventListener("online", run);
    document.removeEventListener("visibilitychange", visible);
  };
}

/** For tests: the network is reachable again. */
export function resetConnectionForTests(): void {
  failed = false;
}
