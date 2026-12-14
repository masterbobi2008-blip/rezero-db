// Registers the service worker (phase 20), in the built app only: the laptop's dev
// server must never keep a worker. A failure is not a crash: the app works without it.
export function registerWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  });
}
