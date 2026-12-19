// The service worker's behaviour (phase 20), written against small interfaces so a
// test can drive it with a fake scope and an in-memory cache. `sw.ts` wires it to
// the real worker. Only the app's own files are kept (see rules.ts); everything
// else is left to the browser: no `respondWith`, so the worker never sees the answer.
//
// Phase 26 adds two things, neither of which touches a request the app makes: at install the
// worker fetches this build's own files into its cache (so a page opens offline even right
// after a deploy), and on Chrome's background sync it sends the saves waiting in the outbox
// (D15 N1) with its own `fetch`, which never passes through this worker's fetch handler.
import { channelName, postTo, sendAll, syncTag, withLock } from "./outbox.ts";
import { cachePrefix, isPage, mayKeep, shellKey, strategyFor } from "./rules.ts";
import { openStore } from "./store.ts";

export interface ExtendableEventLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface SyncEventLike extends ExtendableEventLike {
  tag: string;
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
  addEventListener(type: "sync", listener: (event: SyncEventLike) => void): void;
}

/** The name of this build's cache. */
export function cacheNameFor(commit: string): string {
  return `${cachePrefix}${commit}`;
}

/**
 * Keeps this build's own files: the page shell and every file in /assets/ (the build's list
 * is written into the worker when it is built). Best effort: a file that doesn't come is
 * fetched later, like before, and never stops the worker from installing.
 */
async function keepTheBuild(
  scope: ScopeLike,
  name: string,
  network: typeof fetch,
  files: readonly string[],
): Promise<void> {
  const cache = await scope.caches.open(name);
  const keep = async (path: string, key: string, page: boolean) => {
    const answer = await network(new Request(new URL(path, scope.location.origin)));
    if (mayKeep(answer) && (!page || isPage(answer))) await cache.put(key, answer.clone());
  };
  await Promise.allSettled([
    keep("/", shellKey, true),
    ...files.map((path) => keep(path, new URL(path, scope.location.origin).href, false)),
  ]);
}

/** Sends the outbox from the worker, so a save made offline goes out even with the app closed. */
async function sendOutbox(network: typeof fetch): Promise<void> {
  const store = await openStore();
  const outcome = await withLock(() =>
    sendAll(
      store,
      postTo((url, init) => network(url, init)),
      () => {
        const channel = new BroadcastChannel(channelName);
        channel.postMessage("changed");
        channel.close();
      },
    ),
  );
  // No connection or a server problem: say so, and the browser tries again later.
  if (outcome.stopped === "later") throw new Error("the outbox could not be sent yet");
}

export function setUpWorker(
  scope: ScopeLike,
  commit: string,
  network: typeof fetch,
  files: readonly string[] = [],
): void {
  const name = cacheNameFor(commit);

  // A new worker takes over at once: a new deploy always wins, with no "update ready" step.
  // It waits to take over until its own files are kept, so the old build's cache is only
  // deleted once the new one is complete.
  scope.addEventListener("install", (event) => {
    void scope.skipWaiting();
    event.waitUntil(keepTheBuild(scope, name, network, files));
  });

  scope.addEventListener("sync", (event) => {
    if (event.tag === syncTag) event.waitUntil(sendOutbox(network));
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
