import type { Thread } from "./model";

/**
 * The page a pointer drag at `page` lands on: the server's snap table says which chapter
 * end it settles on (a table read, not a rule); a page the table doesn't list stays put.
 */
export function settle(thread: Pick<Thread, "snap">, page: number): number {
  return thread.snap.find((s) => page >= s.from && page <= s.to)?.page ?? page;
}
