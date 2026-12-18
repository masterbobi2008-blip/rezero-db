// Where the device keeps the outbox and the last copies of the views (phase 26, D15 N1 and N5):
// IndexedDB, written by hand (no module). A browser without it (or a test) gets a store in
// memory, which works the same until the page is closed. The page and the service worker open
// the same database, so a save made in the app can be sent by background sync.
import type { Entry, OutboxStore } from "./outbox.ts";

/** The last answer of a view, kept so the app can open offline ("as of…", D15 N5). */
export interface KeptView {
  key: string;
  data: unknown;
  /** When the server sent it (ISO time). */
  at: string;
}

export interface ViewsStore {
  getView(key: string): Promise<KeptView | undefined>;
  putView(view: KeptView): Promise<void>;
  /** Forgets the copies whose key says so: a new reading position, or signing out (D8). */
  deleteViewsWhere(drop: (key: string) => boolean): Promise<void>;
}

export type Store = OutboxStore & ViewsStore;

const databaseName = "rezero-db";
const outboxStore = "outbox";
const viewsStore = "views";

/** A store in memory: what a browser without IndexedDB gets, and what the tests use. */
export function memoryStore(): Store {
  const entries = new Map<string, Entry>();
  const views = new Map<string, KeptView>();
  // What goes in and out is a copy, as IndexedDB makes (and `undefined` stays `undefined`).
  const copy = <T>(value: T): T =>
    value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
  return {
    list: () => Promise.resolve([...entries.values()].map(copy)),
    get: (opId) => Promise.resolve(copy(entries.get(opId))),
    put: (entry) => {
      entries.set(entry.opId, copy(entry));
      return Promise.resolve();
    },
    delete: (opId) => {
      entries.delete(opId);
      return Promise.resolve();
    },
    clear: () => {
      entries.clear();
      return Promise.resolve();
    },
    getView: (key) => Promise.resolve(copy(views.get(key))),
    putView: (view) => {
      views.set(view.key, copy(view));
      return Promise.resolve();
    },
    deleteViewsWhere: (drop) => {
      for (const k of [...views.keys()]) if (drop(k)) views.delete(k);
      return Promise.resolve();
    },
  };
}

function asPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("IndexedDB failed"));
    };
  });
}

function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      resolve();
    };
    tx.onerror = () => {
      reject(tx.error ?? new Error("IndexedDB failed"));
    };
    tx.onabort = () => {
      reject(tx.error ?? new Error("IndexedDB was stopped"));
    };
  });
}

function idbStore(db: IDBDatabase): Store {
  const one = async <T>(
    name: string,
    mode: IDBTransactionMode,
    request: (s: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const tx = db.transaction(name, mode);
    const [result] = await Promise.all([asPromise(request(tx.objectStore(name))), finished(tx)]);
    return result;
  };
  return {
    list: () => one(outboxStore, "readonly", (s) => s.getAll() as IDBRequest<Entry[]>),
    get: (opId) =>
      one(outboxStore, "readonly", (s) => s.get(opId) as IDBRequest<Entry | undefined>),
    put: async (entry) => {
      await one(outboxStore, "readwrite", (s) => s.put(entry));
    },
    delete: async (opId) => {
      await one(outboxStore, "readwrite", (s) => s.delete(opId));
    },
    clear: async () => {
      await one(outboxStore, "readwrite", (s) => s.clear());
    },
    getView: (key) =>
      one(viewsStore, "readonly", (s) => s.get(key) as IDBRequest<KeptView | undefined>),
    putView: async (view) => {
      await one(viewsStore, "readwrite", (s) => s.put(view));
    },
    deleteViewsWhere: async (drop) => {
      const tx = db.transaction(viewsStore, "readwrite");
      const s = tx.objectStore(viewsStore);
      const keys = (await asPromise(s.getAllKeys())) as string[];
      for (const k of keys) if (drop(k)) s.delete(k);
      await finished(tx);
    },
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(outboxStore, { keyPath: "opId" });
      db.createObjectStore(viewsStore, { keyPath: "key" });
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("IndexedDB failed to open"));
    };
    request.onblocked = () => {
      reject(new Error("IndexedDB is blocked"));
    };
  });
}

let opened: Promise<Store> | undefined;

/** The device's store: IndexedDB where there is one, memory otherwise. Opened once. */
export function openStore(): Promise<Store> {
  opened ??= (async () => {
    if (typeof indexedDB === "undefined") return memoryStore();
    try {
      return idbStore(await openDatabase());
    } catch {
      return memoryStore();
    }
  })();
  return opened;
}

/** For tests: use this store from now on. */
export function useStoreForTests(store: Store | undefined): void {
  opened = store === undefined ? undefined : Promise.resolve(store);
}
