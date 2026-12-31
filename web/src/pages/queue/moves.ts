// The moves on their way (phase 43). A move shows at once and is sent in order, one at a time:
// each is made on the queue the one before it left. Without a connection they stay on the device,
// in order, and are sent when the server can be reached again. They are kept apart from the
// outbox's sessions: only the page sends them, never the service worker, because what became of
// one is shown in the list.
import type { QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { ApiProblem, moveInQueue, type QueueResult, type Schemas } from "../../api/client";
import { newOpId } from "../../api/opId";
import { queueQuery } from "../../api/queries";
import { snackbar } from "../../components/Snackbar";
import { isNetworkFailure, isOnline, onReturn } from "../../outbox/connection";
import { openStore } from "../../sw/store";
import type { Step } from "./model";

export interface Move extends Step {
  opId: string;
  name: string;
  /** The queue it was made on; a move made with no connection has none and is made if it fits. */
  version?: string;
  /** It has waited for a connection. */
  waited: boolean;
}

/** What to do with the server's answer: the page says it, with Undo. */
type Told = (saved: Schemas["QueueSaved"], move: Move) => void;

const storeKey = "queue-moves";
const retryEvery = 30_000;

let moves: readonly Move[] = [];
let sending: Promise<void> | undefined;
let read = false;
const told = new Map<string, Told>();
const listeners = new Set<() => void>();

function set(next: readonly Move[]): void {
  moves = next;
  for (const listener of listeners) listener();
  void openStore()
    .then((store) =>
      next.length === 0
        ? store.deleteViewsWhere((key) => key === storeKey)
        : store.putView({ key: storeKey, data: next, at: new Date().toISOString() }),
    )
    .catch(() => undefined); // not kept: it still works until the page is closed
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The moves the server hasn't answered yet, oldest first. */
export function useMoves(): readonly Move[] {
  return useSyncExternalStore(
    subscribe,
    () => moves,
    () => moves,
  );
}

/** Makes a move: it shows at once, and is sent now or when the connection is back. */
export function makeMove(client: QueryClient, step: Step, name: string, tell: Told): string {
  const opId = newOpId();
  told.set(opId, tell);
  set([...moves, { ...step, name, opId, waited: !isOnline() }]);
  void sendMoves(client);
  return opId;
}

/** Takes back moves that weren't sent; false when one of them was, so it can't be. */
export function takeBack(opIds: readonly string[]): boolean {
  const waiting = moves.filter((m) => opIds.includes(m.opId));
  if (waiting.length < opIds.length || sending !== undefined) return false;
  set(moves.filter((m) => !opIds.includes(m.opId)));
  return true;
}

/** Sends what waits, in order, until it is done or the connection is gone. */
export function sendMoves(client: QueryClient): Promise<void> {
  // Asked first: with nothing to wait for, the work below would end before it is kept here.
  if (moves.length === 0 || !isOnline()) return sending ?? Promise.resolve();
  sending ??= (async () => {
    try {
      let first = moves[0];
      while (first !== undefined && isOnline()) {
        if (!(await send(client, first))) return;
        first = moves[0];
      }
    } finally {
      sending = undefined;
    }
  })();
  return sending;
}

/** One move; false when it has to wait. */
async function send(client: QueryClient, move: Move): Promise<boolean> {
  const { queryKey } = queueQuery;
  let now = move;
  if (!move.waited && move.version === undefined) {
    // On the queue as the last answer left it: the page shows this move on top of that.
    const version = client.getQueryData(queryKey)?.version;
    now = version === undefined ? move : { ...move, version };
    set(moves.map((m) => (m.opId === move.opId ? now : m)));
  }
  const { opId, after, version, item } = now;
  let result: QueueResult | undefined;
  try {
    result = await moveInQueue(item, { opId, after, ...(version !== undefined && { version }) });
  } catch (error) {
    if (isNetworkFailure(error)) {
      set(moves.map((m) => ({ ...m, waited: true })));
      return false;
    }
    // Signed out: it waits for the next visit. Anything else can't be made.
    if (error instanceof ApiProblem && error.status === 401) return false;
  }
  const tell = told.get(opId);
  told.delete(opId);
  if (result?.kind === "saved") {
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, result.data.queue);
    set(moves.filter((m) => m.opId !== opId));
    tell?.(result.data, move);
    if (moves.length === 0) otherViews(client);
    return true;
  }
  // What was made on top of it can't be made either, unless it waited: then each is tried.
  set(now.waited ? moves.filter((m) => m.opId !== opId) : moves.filter((m) => m.waited));
  await client.invalidateQueries({ queryKey });
  if (!now.waited && result?.kind === "meanwhile") snackbar.note(result.words);
  else {
    snackbar.error(
      now.waited
        ? `Couldn’t move ${now.name}, the queue changed meanwhile.`
        : `Couldn’t move ${now.name}. Try again.`,
    );
  }
  return true;
}

/** Every other view that shows something of the queue asks again when it is next seen. */
export function otherViews(client: QueryClient): void {
  void client.invalidateQueries({
    queryKey: ["views"],
    predicate: (query) => query.queryKey[1] !== "queue",
  });
}

/**
 * While someone is signed in: reads what waits on this device and sends it, now, when the
 * connection or the tab comes back, and every half minute. Returns the function that stops it.
 */
export function startMoves(client: QueryClient): () => void {
  const go = () => {
    if (moves.length > 0) void sendMoves(client);
  };
  if (!read) {
    read = true;
    void openStore()
      .then((store) => store.getView(storeKey))
      .then((kept) => {
        if (kept === undefined) return;
        const waiting = (kept.data as Move[]).map((m) => ({ ...m, waited: true }));
        set([...waiting, ...moves]);
        go();
      })
      .catch(() => undefined);
  } else go();
  const stop = onReturn(go);
  const timer = setInterval(() => {
    if (document.visibilityState === "visible") go();
  }, retryEvery);
  return () => {
    clearInterval(timer);
    stop();
  };
}

/** Signing out forgets them here; the device's store is emptied with the copies (kept.ts). */
export function forgetMoves(): void {
  read = false;
  told.clear();
  if (moves.length === 0) return;
  moves = [];
  for (const listener of listeners) listener();
}
