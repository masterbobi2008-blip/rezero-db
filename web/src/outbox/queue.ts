// The outbox on the page's side (phase 26, D15 N1): saving a session, keeping it on the device
// when there is no connection, sending it when there is one (on open, when the connection
// returns, when the tab comes back, and through Chrome's background sync, which the worker
// runs), and telling the person once it arrived. The store and the sending are in `src/sw/`,
// shared with the worker.
import type { QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { changeStoryStatus, reportSignedOut, type ReadingSessionSave } from "../api/client";
import { snackbar } from "../components/Snackbar";
import {
  add,
  channelName,
  inOrder,
  postTo,
  sendAll,
  syncTag,
  withLock,
  type Entry,
  type Outcome,
  type Problem,
  type Saved,
} from "../sw/outbox";
import { openStore } from "../sw/store";
import type { LogForm } from "../pages/log/model";
import { isNetworkFailure, noteNetworkFailure, noteNetworkSuccess, onReturn } from "./connection";
import { dayBefore, sofiaToday } from "./sofia";

// --- What is in the outbox now --------------------------------------------------------------

let entries: readonly Entry[] = [];
const listeners = new Set<() => void>();
let channel: BroadcastChannel | undefined;

/** Reads the device's outbox again and tells whoever shows it. */
export async function refresh(): Promise<void> {
  const store = await openStore();
  const list = await store.list();
  if ((await openStore()) !== store) return; // another store took over meanwhile (tests)
  entries = inOrder(list);
  for (const listener of listeners) listener();
}

/** The outbox changed here: show it, and tell the other tabs and the worker. */
function changed(): void {
  void refresh();
  channel?.postMessage("changed");
}

function listen(): void {
  if (channel !== undefined || typeof BroadcastChannel === "undefined") return;
  channel = new BroadcastChannel(channelName);
  channel.onmessage = () => {
    void refresh();
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  listen();
  if (listeners.size === 1) void refresh();
  return () => {
    listeners.delete(listener);
  };
}

/** Every entry on the device, oldest first. */
export function useOutbox(): readonly Entry[] {
  return useSyncExternalStore(
    subscribe,
    () => entries,
    () => entries,
  );
}

export const waitingIn = (all: readonly Entry[]) => all.filter((e) => e.status === "waiting");
export const refusedIn = (all: readonly Entry[]) => all.filter((e) => e.status === "refused");

// --- Saving ---------------------------------------------------------------------------------

export interface QueueInput {
  form: LogForm;
  /** The item's title as shown (the page knows it; it is only for lists of waiting sessions). */
  title: string;
  /** One per set of details: a second tap of Save on the same details is the same save. */
  opId: string;
  now?: Date;
}

/**
 * The request a session is saved with. The day is fixed here, on the device, in Sofia's time:
 * Today and Yesterday become the plain date they mean at this moment ("other" and that date), so
 * a session logged at 23:50 and sent at 00:10 keeps the earlier day (D15 N1). `loggedAt` is the
 * moment of the tap, so sessions keep the order they were logged in.
 */
export function saveRequest(input: QueueInput): { save: ReadingSessionSave; date: string } {
  const { form, opId } = input;
  const now = input.now ?? new Date();
  const date =
    form.dateMode === "today"
      ? sofiaToday(now)
      : form.dateMode === "yesterday"
        ? dayBefore(sofiaToday(now))
        : form.otherDate;
  const save: ReadingSessionSave = {
    opId,
    work: form.work,
    from: form.from,
    to: form.to,
    dateMode: "other",
    otherDate: date,
    reread: form.reread,
    estimated: form.estimated,
    otherTitle: form.otherTitle,
    otherPages: form.otherPages,
    notes: form.notes === "" ? null : form.notes,
    loggedAt: now.toISOString(),
  };
  return { save, date };
}

/** Puts a session in the outbox (a repeat of the same operation ID adds nothing). */
export async function queueSave(input: QueueInput): Promise<Entry> {
  const store = await openStore();
  const existing = await store.get(input.opId);
  if (existing !== undefined) return existing;
  const now = input.now ?? new Date();
  const { save, date } = saveRequest({ ...input, now });
  const entry: Entry = {
    opId: input.opId,
    body: JSON.stringify(save),
    shown: {
      work: input.form.work,
      title: input.title,
      from: input.form.from,
      to: input.form.to,
      date,
    },
    createdAt: now.toISOString(),
    status: "waiting",
  };
  await add(store, entry);
  changed();
  void askForBackgroundSync();
  return entry;
}

// --- Sending --------------------------------------------------------------------------------

/** What the app does after something went out (the runtime sets it: refetch what a save changes). */
let afterSent: (() => void) | undefined;

/** Entries a page is waiting on itself: the runtime doesn't announce those. */
const ownedByAPage = new Set<string>();

/** The real network, as the page sees it: a failure or an answer both say whether we are online. */
function poster(timeoutMs: number) {
  // A `Request` made against the page's own address, as the client makes its own (and tests stand in for).
  const post = postTo(
    (url, init) => globalThis.fetch(new Request(new URL(url, window.location.origin), init)),
    timeoutMs,
  );
  return async (entry: Entry) => {
    try {
      const result = await post(entry);
      noteNetworkSuccess();
      if (result.kind === "signed-out") reportSignedOut();
      return result;
    } catch (error) {
      if (isNetworkFailure(error)) noteNetworkFailure();
      throw error;
    }
  };
}

/**
 * Sends what waits, oldest first and one at a time; with `only`, up to and including that one.
 * It takes the lock the worker takes, so the page and a background sync never send at once.
 */
export async function sendWaiting(only?: string, timeoutMs = 15_000): Promise<Outcome> {
  const store = await openStore();
  const outcome = await withLock(() => sendAll(store, poster(timeoutMs), changed, only));
  if (outcome.sent > 0) afterSent?.();
  return outcome;
}

/** What became of a save the person just made. */
export type SaveOutcome =
  | { kind: "saved"; answer: Saved }
  | { kind: "refused"; problem: Problem }
  /** Kept on the device: no connection, or the server wasn't ready. It is sent later. */
  | { kind: "queued" }
  | { kind: "signed-out" };

/**
 * Saves a session the way every save goes now: into the outbox first (so nothing is lost), then
 * sent at once when the server can be reached. Answered by the server: `saved` or `refused`,
 * and the entry is removed (the page shows it). Otherwise it stays, and `queued` says so.
 */
export async function saveSession(input: QueueInput): Promise<SaveOutcome> {
  const entry = await queueSave(input);
  // With no network at all there is nothing to try; with one that may be dead, try (it times out).
  if (!navigator.onLine) return { kind: "queued" };
  ownedByAPage.add(entry.opId);
  try {
    const outcome = await sendWaiting(entry.opId, 10_000);
    const store = await openStore();
    const now = await store.get(entry.opId);
    if (now?.status === "sent" && now.answer !== undefined) {
      await store.delete(entry.opId);
      changed();
      return { kind: "saved", answer: now.answer };
    }
    if (now?.status === "refused" && now.problem !== undefined) {
      await store.delete(entry.opId);
      changed();
      return { kind: "refused", problem: now.problem };
    }
    return outcome.stopped === "signed-out" ? { kind: "signed-out" } : { kind: "queued" };
  } finally {
    ownedByAPage.delete(entry.opId);
  }
}

/** Takes a session out of the outbox for good (Discard, or fixed and saved again). */
export async function discard(opId: string): Promise<void> {
  const store = await openStore();
  await store.delete(opId);
  changed();
}

/** Empties the outbox: signing out with sessions waiting, once the person agreed. */
export async function clearOutbox(): Promise<void> {
  const store = await openStore();
  await store.clear();
  changed();
}

// --- Telling the person ---------------------------------------------------------------------

/**
 * A session that went out while no page was waiting for it (the app was opened later, or the
 * worker sent it): say so once, with Set completed when the server asked, and forget it.
 */
const announcing = new Set<string>();

async function announceSent(): Promise<void> {
  const store = await openStore();
  for (const entry of entries) {
    if (entry.status !== "sent" || entry.answer === undefined) continue;
    if (ownedByAPage.has(entry.opId) || announcing.has(entry.opId)) continue;
    announcing.add(entry.opId); // two runs at once must not say it twice
    await store.delete(entry.opId);
    const { answer } = entry;
    const story = answer.askCompleted ? answer.story : undefined;
    snackbar.success(
      answer.message,
      story === undefined
        ? undefined
        : {
            label: "Set completed",
            onPress: () => {
              void setCompleted(story, answer);
            },
          },
    );
    changed();
  }
}

async function setCompleted(story: { id: string; version: number }, answer: Saved): Promise<void> {
  try {
    const result = await changeStoryStatus(story.id, story.version, "completed");
    if (result.kind === "saved") snackbar.success(answer.completedMessage ?? answer.message);
    else snackbar.error("The story changed elsewhere. Set it Completed again from its page.");
  } catch {
    snackbar.error("Completed couldn’t be set. Try again from the story’s page.");
  }
}

// --- Running --------------------------------------------------------------------------------

/** Asks Chrome to send the outbox when the connection returns, even with the app closed. */
async function askForBackgroundSync(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const sync = (registration as { sync?: { register(tag: string): Promise<void> } } | undefined)
      ?.sync;
    await sync?.register(syncTag);
  } catch {
    // No service worker, or no background sync here: the app sends on open and on reconnecting.
  }
}

/** Asks the browser not to clear what the device keeps (the outbox) when it is short of room. */
async function askToKeep(): Promise<void> {
  try {
    await navigator.storage.persist();
  } catch {
    // Not offered: the outbox still works, it just isn't protected.
  }
}

/** How often a tab that is open and has sessions waiting tries again. */
const retryEvery = 30_000;

/**
 * Starts the outbox while someone is signed in: reads it, sends what waits now, and again when
 * the connection returns or the tab comes back. Returns the function that stops it.
 */
export function startOutbox(client: QueryClient): () => void {
  afterSent = () => {
    void client.invalidateQueries({ queryKey: ["views"] });
  };
  const subscription = subscribe(() => {
    void announceSent();
  });
  void askToKeep();
  void refresh().then(async () => {
    if (waitingIn(entries).length > 0) {
      void askForBackgroundSync();
      await sendWaiting();
    }
    await announceSent();
  });
  const send = () => {
    if (waitingIn(entries).length > 0) void sendWaiting();
  };
  const stopReturn = onReturn(send);
  const timer = setInterval(() => {
    if (document.visibilityState === "visible") send();
  }, retryEvery);
  return () => {
    clearInterval(timer);
    stopReturn();
    subscription();
    afterSent = undefined;
  };
}

/** For tests: forget everything this module holds in memory. */
export function resetOutboxForTests(): void {
  entries = [];
  announcing.clear();
  ownedByAPage.clear();
  afterSent = undefined;
}
