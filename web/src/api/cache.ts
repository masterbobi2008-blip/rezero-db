// The data cache follows the reading position (D8): when Home reports a
// different position, every other view kept in memory is dropped, so no
// page shows an answer made for an earlier position. Nothing is kept
// between visits in memory: what the device keeps for offline is the last copy of a few views
// (kept.ts, phase 26), dropped by the same rule; pages refetch when the tab comes back
// (A5, TanStack Query's default).
import type { QueryClient } from "@tanstack/react-query";
import { dropViewsExcept } from "./kept";

function positionOf(data: unknown): number | undefined {
  if (typeof data !== "object" || data === null || !("readingPosition" in data)) return undefined;
  return typeof data.readingPosition === "number" ? data.readingPosition : undefined;
}

/** Watches the cache; returns the function that stops watching. */
export function followReadingPosition(client: QueryClient): () => void {
  let last: number | undefined;
  return client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success") return;
    const position = positionOf(event.query.state.data);
    if (position === undefined) return;
    if (last !== undefined && position !== last) {
      client.removeQueries({
        predicate: (q) => q !== event.query && q.queryKey[0] === "views",
      });
      // The copies kept on the device for offline (phase 26) follow the same rule.
      void dropViewsExcept(event.query.queryKey as readonly unknown[]);
    }
    last = position;
  });
}
