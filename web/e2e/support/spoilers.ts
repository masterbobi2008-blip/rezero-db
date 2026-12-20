// The on-screen spoiler check (phase 30, D12 S2, D8). The made-up data puts the marker CANARY#<n> in
// every value the reveal rules hide at the made-up position, so a marker anywhere the person could see
// or the device keeps is a leak. This looks in the page as it is now: what is shown, every attribute, the
// title, what is typed in a field, and what the device keeps (local and session storage, IndexedDB, the
// service worker's cache). It answers only WHERE a marker was found, never the value around it.
import type { Page } from "@playwright/test";

export const canary = "CANARY#";

/** Places on the page, now, that hold a hidden value's marker (empty when the page is clean). */
export async function findCanaries(page: Page): Promise<string[]> {
  return page.evaluate(async (marker) => {
    const where = new Set<string>();
    const has = (text: string | null | undefined): boolean =>
      typeof text === "string" && text.includes(marker);

    if (has(document.title)) where.add("the tab's title");
    if (has(document.body.innerText)) where.add("the visible text");
    // Attributes, hidden text, aria-labels, data-*, links: everything the markup says.
    if (has(document.documentElement.outerHTML))
      where.add("the page's markup (an attribute or hidden text)");
    for (const field of document.querySelectorAll("input, textarea, select")) {
      if (has((field as HTMLInputElement).value)) where.add("a field's value");
    }

    for (const [name, store] of [
      ["local storage", window.localStorage],
      ["session storage", window.sessionStorage],
    ] as const) {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key !== null && (has(key) || has(store.getItem(key)))) where.add(name);
      }
    }

    // IndexedDB: only databases that exist (opening one by name would make an empty one).
    if ("databases" in indexedDB) {
      for (const info of await indexedDB.databases()) {
        if (info.name === undefined) continue;
        const name = info.name;
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => {
            resolve(request.result);
          };
          request.onerror = () => {
            reject(request.error ?? new Error("indexedDB.open failed"));
          };
        });
        for (const store of Array.from(db.objectStoreNames)) {
          const rows = await new Promise<unknown[]>((resolve, reject) => {
            const request = db.transaction(store, "readonly").objectStore(store).getAll();
            request.onsuccess = () => {
              resolve(request.result);
            };
            request.onerror = () => {
              reject(request.error ?? new Error("getAll failed"));
            };
          });
          if (has(JSON.stringify(rows))) where.add(`the device's database (${name}: ${store})`);
        }
        db.close();
      }
    }

    // The service worker's cache: the app's own files only, but a leak there would stay on the device.
    for (const cacheName of await caches.keys()) {
      const cache = await caches.open(cacheName);
      for (const request of await cache.keys()) {
        if (has(request.url)) where.add("the service worker's cache (an address)");
        const response = await cache.match(request);
        const type = response?.headers.get("content-type") ?? "";
        if (response !== undefined && /text|json|javascript|xml|svg/.test(type)) {
          if (has(await response.clone().text())) where.add("the service worker's cache (a file)");
        }
      }
    }
    return [...where];
  }, canary);
}

/** True when a piece of text (a console line, an API answer, a request body) holds a marker. */
export function holdsCanary(text: string | null | undefined): boolean {
  return typeof text === "string" && text.includes(canary);
}
