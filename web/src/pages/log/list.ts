import type { ListGroup } from "./model";

/**
 * The item list narrowed by what is typed in the search box: the entries whose title holds
 * the words (any case), and only the groups that still have one. The server sends the whole
 * list in its fixed order; this only hides rows.
 */
export function narrowList(groups: readonly ListGroup[], search: string): readonly ListGroup[] {
  const q = search.trim().toLowerCase();
  if (q === "") return groups;
  return groups
    .map((g) => ({ ...g, entries: g.entries.filter((e) => e.title.toLowerCase().includes(q)) }))
    .filter((g) => g.entries.length > 0);
}
