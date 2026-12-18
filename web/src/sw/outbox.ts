// The offline outbox's core (phase 26, D15 N1): saves made without signal wait on the device
// and are sent later, oldest first, one at a time. This file is plain code against small
// interfaces, shared by the page and the service worker (background sync), so a test drives it
// with an in-memory store and a fake network. It imports nothing: the worker is one plain script.
//
// What a device holds here is only what the person typed and what the API already sent through
// the reveal rules (an item's title, a "Session logged" message). Never a hidden name (D15).

/** The one address a save is sent to (the API's base path and the contract's path). */
export const savePath = "/api/v1/reading-sessions";

/** The tag of Chrome's background sync. */
export const syncTag = "rezero-outbox";

/** The lock the page and the worker take while they send, so they never send at once. */
export const lockName = "rezero-outbox";

/** The channel the page and the worker tell each other on when the outbox changed. */
export const channelName = "rezero-outbox";

/** What an entry shows in a list: the person's own words and dates, never worked out. */
export interface Shown {
  /** The item's work ID ("other" for something typed), to match an entry to the Log page's item. */
  work: string;
  title: string;
  from: string;
  to: string;
  /** The session's day, fixed on the device when it was logged ("2026-12-19"). */
  date: string;
}

/** One field the server didn't accept. */
export interface FieldProblem {
  field: string;
  message: string;
}

/** Why the server refused a save that was sent. */
export interface Problem {
  status: number;
  /** The server's own words, when it sent a title. */
  title?: string;
  fields: FieldProblem[];
}

/** The server's answer to a save (the parts the app needs once it is sent). */
export interface Saved {
  message: string;
  askCompleted: boolean;
  completedMessage?: string;
  story?: { id: string; version: number; status: string };
}

/**
 * waiting: not sent yet (or sent and the answer didn't arrive); sent: the server has it, the
 * app tells the person once and then forgets it; refused: the server said no, kept until the
 * person fixes or discards it.
 */
export type Status = "waiting" | "sent" | "refused";

export interface Entry {
  opId: string;
  /** The exact JSON text that is sent, every time: the server compares a repeat with it. */
  body: string;
  shown: Shown;
  /** When it was saved on the device (ISO time). Entries go out in this order. */
  createdAt: string;
  status: Status;
  problem?: Problem;
  answer?: Saved;
}

/** Where entries are kept (IndexedDB on the device; memory in tests). */
export interface OutboxStore {
  list(): Promise<Entry[]>;
  get(opId: string): Promise<Entry | undefined>;
  put(entry: Entry): Promise<void>;
  delete(opId: string): Promise<void>;
  clear(): Promise<void>;
}

/** What became of one send. */
export type Sent =
  | { kind: "saved"; answer: Saved }
  | { kind: "refused"; problem: Problem }
  | { kind: "signed-out" }
  | { kind: "later" };

/** Sends one entry's body. Throws on no connection (that is "later" too). */
export type Poster = (entry: Entry) => Promise<Sent>;

/** Oldest first; the ID breaks a tie. */
export function inOrder(entries: readonly Entry[]): Entry[] {
  return [...entries].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.opId.localeCompare(b.opId),
  );
}

/** What `sendAll` did, for the page to say. */
export interface Outcome {
  sent: number;
  refused: number;
  /** Why it stopped before the end, if it did. */
  stopped?: "signed-out" | "later";
}

/**
 * Adds an entry unless that operation ID is already there (a second tap on Save, or a retry,
 * adds nothing: the first one stands). Returns whether it was new.
 */
export async function add(store: OutboxStore, entry: Entry): Promise<boolean> {
  if ((await store.get(entry.opId)) !== undefined) return false;
  await store.put(entry);
  return true;
}

/**
 * Sends every waiting entry, oldest first and one at a time (D15 N1).
 * - Saved: the entry becomes "sent" with the server's answer.
 * - Refused (the server said no): it becomes "refused", and the ones behind it still go.
 * - Signed out (401): everything stays, and sending stops: after the next sign-in it goes.
 * - Anything else (no connection, a server error, a time-out): everything stays, sending stops.
 * `changed` is called after every write so a page can show the new state.
 */
export async function sendAll(
  store: OutboxStore,
  post: Poster,
  changed: () => void = () => undefined,
  only?: string,
): Promise<Outcome> {
  const outcome: Outcome = { sent: 0, refused: 0 };
  for (const entry of inOrder(await store.list())) {
    if (entry.status !== "waiting") continue;
    // `only` sends one entry, but never ahead of an older one that is still waiting: the server
    // would see them in a different order than they were logged.
    let result: Sent;
    try {
      result = await post(entry);
    } catch {
      outcome.stopped = "later";
      return outcome;
    }
    if (result.kind === "saved") {
      await store.put({ ...entry, status: "sent", answer: result.answer, problem: undefined });
      outcome.sent += 1;
    } else if (result.kind === "refused") {
      await store.put({ ...entry, status: "refused", problem: result.problem });
      outcome.refused += 1;
    } else {
      outcome.stopped = result.kind;
      return outcome;
    }
    changed();
    if (only === entry.opId) return outcome;
  }
  return outcome;
}

function textOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function problemFrom(status: number, body: unknown): Problem {
  const out: Problem = { status, fields: [] };
  if (typeof body !== "object" || body === null) return out;
  out.title = textOf((body as { title?: unknown }).title);
  const errors = (body as { errors?: unknown }).errors;
  if (Array.isArray(errors)) {
    for (const e of errors) {
      if (typeof e !== "object" || e === null) continue;
      const field = textOf((e as { field?: unknown }).field);
      const message = textOf((e as { message?: unknown }).message);
      if (field !== undefined && message !== undefined) out.fields.push({ field, message });
    }
  }
  return out;
}

function savedFrom(body: unknown): Saved | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const b = body as Record<string, unknown>;
  const message = textOf(b.message);
  if (message === undefined) return undefined;
  const saved: Saved = { message, askCompleted: b.askCompleted === true };
  const completedMessage = textOf(b.completedMessage);
  if (completedMessage !== undefined) saved.completedMessage = completedMessage;
  const story = b.story;
  if (typeof story === "object" && story !== null) {
    const s = story as Record<string, unknown>;
    const id = textOf(s.id);
    const status = textOf(s.status);
    if (id !== undefined && status !== undefined && typeof s.version === "number") {
      saved.story = { id, version: s.version, status };
    }
  }
  return saved;
}

/**
 * Waits for `promise` at most `ms`; a time-out is a failure like a dropped connection (the save
 * may still arrive at the server: sent again later, it is answered from what it stored).
 */
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new DOMException("The save took too long", "TimeoutError"));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error("The save failed"));
      },
    );
  });
}

/** The pieces of `fetch` a send needs (the page's and the worker's both fit). */
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/**
 * The poster for the real API: the entry's own body, byte for byte, so a repeat is the same
 * request (the server compares them). 201 is saved (also what a repeat answers); 401 is
 * "sign in first"; 404, 409 and 422 are the server's "no" and won't change by asking again;
 * everything else (403, 5xx, no connection) is "later".
 */
export function postTo(fetcher: Fetcher, timeoutMs = 15_000): Poster {
  return async (entry) => {
    const response = await within(
      fetcher(savePath, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: entry.body,
        credentials: "same-origin",
      }),
      timeoutMs,
    );
    if (response.status === 401) return { kind: "signed-out" };
    if (response.status === 201) {
      const answer = savedFrom(await response.json().catch(() => undefined));
      return answer === undefined ? { kind: "later" } : { kind: "saved", answer };
    }
    if ([404, 409, 422].includes(response.status)) {
      const body: unknown = await response.json().catch(() => undefined);
      return { kind: "refused", problem: problemFrom(response.status, body) };
    }
    return { kind: "later" };
  };
}

/** Takes the lock where the browser has one, and just runs where it doesn't. */
export async function withLock<T>(run: () => Promise<T>): Promise<T> {
  const locks = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks;
  if (locks === undefined) return run();
  return locks.request(lockName, run);
}
