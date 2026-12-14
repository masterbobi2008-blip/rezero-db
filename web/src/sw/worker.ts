// The service worker's behaviour (phase 20), written against small interfaces so a
// test can drive it with a fake scope and an in-memory cache. `sw.ts` wires it to
// the real worker. Only the app's own files are kept (see rules.ts); everything
// else is left to the browser: no `respondWith`, so the worker never sees the answer.
import { cachePrefix, isPage, mayKeep, shellKey, strategyFor } from "./rules.ts";

export interface ExtendableEventLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface FetchEventLike extends ExtendableEventLike {
  request: Request;
  respondWith(response: Promise<Response>): void;
}

/** What the worker needs of its scope (`ServiceWorkerGlobalScope` fits). */
export interface ScopeLike {
  location: { origin: string };
  caches: CacheStorage;
  clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(
    type: "install" | "activate",
    listener: (event: ExtendableEventLike) => void,
  ): void;
  addEventListener(type: "fetch", listener: (event: FetchEventLike) => void): void;
}

/** The name of this build's cache. */
export function cacheNameFor(commit: string): string {
  return `${cachePrefix}${commit}`;
}

export function setUpWorker(scope: ScopeLike, commit: string, network: typeof fetch): void {
  const name = cacheNameFor(commit);

  // A new worker takes over at once: a new deploy always wins, with no "update ready" step.
  scope.addEventListener("install", () => {
    void scope.skipWaiting();
  });

  // Only our own old caches are deleted, and then the worker takes the open pages.
  scope.addEventListener("activate", (event) => {
    event.waitUntil(
      (async () => {
        const names = await scope.caches.keys();
        await Promise.all(
          names
            .filter((n) => n.startsWith(cachePrefix) && n !== name)
            .map((n) => scope.caches.delete(n)),
        );
        await scope.clients.claim();
      })(),
    );
  });

  scope.addEventListener("fetch", (event) => {
    const { request } = event;
    const strategy = strategyFor(request, scope.location.origin);
    if (strategy === "pass") return; // the API, other origins, saves: not ours

    event.respondWith(
      (async () => {
        const cache = await scope.caches.open(name);
        if (strategy === "assets") {
          // The files in /assets/ have the hash of their content in their name: they never change.
          const kept = await cache.match(request);
          if (kept !== undefined) return kept;
          const fresh = await network(request);
          if (mayKeep(fresh)) await cache.put(request, fresh.clone());
          return fresh;
        }
        // The page shell, the icons and the manifest: the network first, so a new version always
        // wins when online; the kept copy only when the network fails.
        const key = strategy === "shell" ? shellKey : request.url;
        try {
          const fresh = await network(request);
          if (mayKeep(fresh) && (strategy !== "shell" || isPage(fresh))) {
            await cache.put(key, fresh.clone());
          }
          return fresh;
        } catch (failure) {
          const kept = await cache.match(key);
          if (kept !== undefined) return kept;
          throw failure;
        }
      })(),
    );
  });
}
