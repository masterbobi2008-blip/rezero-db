import { describe, expect, it, vi } from "vitest";
import { cacheNameFor, setUpWorker, type FetchEventLike, type ScopeLike } from "./worker";

const origin = "https://app.example";

/** A cache in memory: only what the worker uses. */
class MemoryCache {
  readonly items = new Map<string, Response>();
  private key(request: Request | string): string {
    return typeof request === "string" ? new URL(request, origin).href : request.url;
  }
  match(request: Request | string): Promise<Response | undefined> {
    return Promise.resolve(this.items.get(this.key(request))?.clone());
  }
  put(request: Request | string, response: Response): Promise<void> {
    this.items.set(this.key(request), response);
    return Promise.resolve();
  }
}

class MemoryStorage {
  readonly all = new Map<string, MemoryCache>();
  open(name: string): Promise<MemoryCache> {
    let cache = this.all.get(name);
    if (cache === undefined) {
      cache = new MemoryCache();
      this.all.set(name, cache);
    }
    return Promise.resolve(cache);
  }
  keys(): Promise<string[]> {
    return Promise.resolve([...this.all.keys()]);
  }
  delete(name: string): Promise<boolean> {
    return Promise.resolve(this.all.delete(name));
  }
}

/** A worker scope that keeps its listeners, so a test can fire the events. */
function build(network: typeof fetch, commit = "abc1234") {
  const storage = new MemoryStorage();
  const skipWaiting = vi.fn(() => Promise.resolve());
  const claim = vi.fn(() => Promise.resolve());
  const listeners = new Map<string, (event: never) => void>();
  const scope = {
    location: { origin },
    caches: storage as unknown as CacheStorage,
    clients: { claim },
    skipWaiting,
    addEventListener: (type: string, listener: (event: never) => void) => {
      listeners.set(type, listener);
    },
  } as unknown as ScopeLike;
  setUpWorker(scope, commit, network);

  /** Fires a fetch event; resolves to the answer, or `"left alone"` when the worker didn't take it. */
  async function fetchEvent(
    url: string,
    init: { method?: string; mode?: RequestMode } = {},
  ): Promise<Response | "left alone"> {
    let answer: Promise<Response> | undefined;
    const request = new Request(`${origin}${url}`, { method: init.method ?? "GET" });
    // `mode: "navigate"` can't be set on a new Request, so the test says it on the object.
    const event = {
      request: Object.defineProperty(request, "mode", { value: init.mode ?? "cors" }),
      waitUntil: () => undefined,
      respondWith: (response: Promise<Response>) => {
        answer = response;
      },
    } as unknown as FetchEventLike;
    listeners.get("fetch")?.(event as never);
    return answer === undefined ? "left alone" : answer;
  }
  return { storage, skipWaiting, claim, listeners, fetchEvent };
}

/** A real same-origin answer has the type "basic"; a hand-made Response says "default". */
function basic(response: Response): Response {
  return Object.defineProperty(response, "type", { value: "basic" });
}

const html = () =>
  basic(
    new Response("<!doctype html><title>app</title>", {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    }),
  );

describe("the service worker", () => {
  it("takes over at once and deletes only the app's own old caches", async () => {
    const worker = build(vi.fn());
    await worker.storage.open("rezero-app-old1");
    await worker.storage.open("rezero-app-old2");
    await worker.storage.open(cacheNameFor("abc1234"));
    await worker.storage.open("someone-elses");

    worker.listeners.get("install")?.({ waitUntil: () => undefined } as never);
    expect(worker.skipWaiting).toHaveBeenCalledTimes(1);

    let done: Promise<unknown> = Promise.resolve();
    worker.listeners.get("activate")?.({
      waitUntil: (promise: Promise<unknown>) => {
        done = promise;
      },
    } as never);
    await done;
    expect([...worker.storage.all.keys()].sort()).toEqual(["rezero-app-abc1234", "someone-elses"]);
    expect(worker.claim).toHaveBeenCalledTimes(1);
  });

  it("leaves the API, the golden page, other origins and every save to the browser, and keeps nothing of them", async () => {
    const network = vi.fn(() => Promise.resolve(new Response("{}", { status: 200 })));
    const worker = build(network);
    expect(await worker.fetchEvent("/api/v1/views/home")).toBe("left alone");
    expect(await worker.fetchEvent("/api/v1/session", { mode: "navigate" })).toBe("left alone");
    expect(await worker.fetchEvent("/golden", { mode: "navigate" })).toBe("left alone");
    expect(await worker.fetchEvent("/dev/views", { mode: "navigate" })).toBe("left alone");
    expect(await worker.fetchEvent("/api/v1/sessions", { method: "POST" })).toBe("left alone");
    expect(await worker.fetchEvent("/assets/main.js", { method: "PUT" })).toBe("left alone");
    expect(network).not.toHaveBeenCalled();
    expect(worker.storage.all.size).toBe(0);
  });

  it("serves a file from /assets/ from the cache after the first time", async () => {
    const network = vi.fn(() =>
      Promise.resolve(
        basic(
          new Response("console.log(1)", {
            status: 200,
            headers: { "cache-control": "public, max-age=31536000, immutable" },
          }),
        ),
      ),
    );
    const worker = build(network);
    const first = await worker.fetchEvent("/assets/main-abc.js");
    expect(first).not.toBe("left alone");
    expect(network).toHaveBeenCalledTimes(1);
    const second = await worker.fetchEvent("/assets/main-abc.js");
    expect(network).toHaveBeenCalledTimes(1); // from the cache
    expect(second === "left alone" ? "" : await second.text()).toBe("console.log(1)");
  });

  it("keeps no answer that failed or says no-store", async () => {
    const failing = build(() => Promise.resolve(basic(new Response("nope", { status: 500 }))));
    await failing.fetchEvent("/assets/a.js");
    const secret = build(() =>
      Promise.resolve(
        basic(new Response("x", { status: 200, headers: { "cache-control": "no-store" } })),
      ),
    );
    await secret.fetchEvent("/assets/b.js");
    for (const worker of [failing, secret]) {
      const cache = worker.storage.all.get(cacheNameFor("abc1234"));
      expect(cache?.items.size ?? 0).toBe(0);
    }
  });

  it("opens a page from the network, and from the kept shell only when the network fails", async () => {
    let online = true;
    const network = vi.fn(() =>
      online ? Promise.resolve(html()) : Promise.reject(new TypeError("offline")),
    );
    const worker = build(network);

    const live = await worker.fetchEvent("/reading", { mode: "navigate" });
    expect(live === "left alone" ? "" : await live.text()).toContain("app");
    expect(worker.storage.all.get(cacheNameFor("abc1234"))?.items.size).toBe(1);

    online = false;
    const kept = await worker.fetchEvent("/side-content", { mode: "navigate" });
    expect(kept === "left alone" ? "" : await kept.text()).toContain("app");
  });

  it("has no shell to show on a first visit with no connection, and keeps no answer that isn't a page", async () => {
    const offline = build(() => Promise.reject(new TypeError("offline")));
    await expect(offline.fetchEvent("/reading", { mode: "navigate" })).rejects.toThrow("offline");

    const notAPage = build(() =>
      Promise.resolve(
        basic(new Response("{}", { status: 200, headers: { "content-type": "application/json" } })),
      ),
    );
    await notAPage.fetchEvent("/reading", { mode: "navigate" });
    expect(notAPage.storage.all.get(cacheNameFor("abc1234"))?.items.size ?? 0).toBe(0);
  });
});
