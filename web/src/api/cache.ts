// The data cache follows the reading position (D8): when Home reports a
// different position, every other view kept in memory is dropped, so no
// page shows an answer made for an earlier position. Nothing is kept
// between visits (memory only), and pages refetch when the tab comes back
// (A5, TanStack Query's default).
import type { QueryClient } from "@tanstack/react-query";

function positionOf(data: unknown): number | undefined {
  if (typeof data !== "object" || data === null || !("view" in data)) return undefined;
  const view = data.view;
  if (typeof view !== "object" || view === null || !("readingPosition" in view)) return undefined;
  return typeof view.readingPosition === "number" ? view.readingPosition : undefined;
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
    }
    last = position;
  });
}
