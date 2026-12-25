// The last copy of each view, kept on the device so the app opens offline (phase 26, D15 N5):
// when a view's request fails on the network, the copy of its last answer is shown, labelled
// "as of…". A copy is only what the API already sent through the reveal rules, so a device
// never holds a hidden name (D8, D15). Copies are dropped when the reading position moves
// (cache.ts) and when the session ends (auth/watch.ts).
import { useSyncExternalStore } from "react";
import { isNetworkFailure } from "../outbox/connection";
import { openStore } from "../sw/store";

/** The key a query's copy is kept under. */
export function keyOf(queryKey: readonly unknown[]): string {
  return queryKey.map(String).join("|");
}

/** The keys of views that depend on the reading position (queries keyed under "views"). */
const isView = (key: string) => key.startsWith("views|");

/** The views now showing a copy, and when each copy's answer was made. */
const copies = new Map<string, string>();
const listeners = new Set<() => void>();

function tell(): void {
  for (const listener of listeners) listener();
}

/** Whether any page is showing a copy now (the app asks the server again when the network is back). */
export function showingACopy(): boolean {
  return copies.size > 0;
}

export interface KeptOptions<T> {
  /** Whether an answer is worth keeping (a "nobody is signed in" answer isn't). */
  keep?: (answer: T) => boolean;
}

/**
 * Asks the server; keeps the answer. If the request fails on the network (not an answer from the
 * API) and a copy exists, gives the copy instead and remembers that it is one.
 */
export async function kept<T>(
  queryKey: readonly unknown[],
  ask: () => Promise<T>,
  options: KeptOptions<T> = {},
): Promise<T> {
  const key = keyOf(queryKey);
  try {
    const answer = await ask();
    if (copies.delete(key)) tell();
    if (options.keep === undefined || options.keep(answer)) {
      void openStore()
        .then((store) => store.putView({ key, data: answer, at: new Date().toISOString() }))
        .catch(() => undefined); // not kept: the page still has the answer
    }
    return answer;
  } catch (error) {
    if (!isNetworkFailure(error)) throw error;
    const store = await openStore().catch(() => undefined);
    const copy = await store?.getView(key).catch(() => undefined);
    if (copy === undefined) throw error;
    if (copies.get(key) !== copy.at) {
      copies.set(key, copy.at);
      tell();
    }
    return copy.data as T;
  }
}

/** Forgets one view's copy: what it showed is gone (a deleted story, phase 34). */
export async function dropView(queryKey: readonly unknown[]): Promise<void> {
  const key = keyOf(queryKey);
  const store = await openStore().catch(() => undefined);
  await store?.deleteViewsWhere((other) => other === key).catch(() => undefined);
  if (copies.delete(key)) tell();
}

/** Forgets every copy of a view but one: the reading position moved (D8). */
export async function dropViewsExcept(queryKey: readonly unknown[]): Promise<void> {
  const keep = keyOf(queryKey);
  const store = await openStore().catch(() => undefined);
  await store?.deleteViewsWhere((key) => isView(key) && key !== keep).catch(() => undefined);
  for (const key of [...copies.keys()]) if (isView(key) && key !== keep) copies.delete(key);
  tell();
}

/** Forgets every copy: the session ended, and nothing of it may show in the next (D15). */
export async function dropAllViews(): Promise<void> {
  const store = await openStore().catch(() => undefined);
  await store?.deleteViewsWhere(() => true).catch(() => undefined);
  copies.clear();
  tell();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** When the answer a page shows was made, if it is a copy (the server couldn't be reached). */
export function useAsOf(queryKey: readonly unknown[]): string | undefined {
  const key = keyOf(queryKey);
  return useSyncExternalStore(
    subscribe,
    () => copies.get(key),
    () => undefined,
  );
}

/** For tests: forget the copies now showing. */
export function resetKeptForTests(): void {
  copies.clear();
}
