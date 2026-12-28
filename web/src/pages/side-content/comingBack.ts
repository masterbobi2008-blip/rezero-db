// Coming back from a story (phase 31, Bobi's picks 22A): where the list was when a story was
// opened from it. Kept in memory only, and used once, and only for the same page and address.
// Rankings (phase 41) comes back the same way.

export type ListPage = "side-content" | "rankings";

interface Left {
  id: string;
  y: number;
  page: ListPage;
  address: string;
  /** After a save (phase 36): what the list says, and the row is brought into view. */
  saved?: string;
}

let left: Left | null = null;
/** Where the Side content list was last left, for a save to come back to. */
let list = { y: 0, address: "" };

const here = () => ({ y: window.scrollY, address: window.location.search });

export function leaveList(): void {
  list = here();
}

export function leaveFor(id: string, page: ListPage = "side-content"): void {
  if (page === "side-content") leaveList();
  left = { id, page, ...here() };
}

/**
 * A story was saved on the form (picks 12B): the list comes back where it was, with the story's
 * row glowing and `words` in the snackbar. Returns the list's address.
 */
export function arriveWith(id: string, words: string): string {
  left = { id, page: "side-content", ...list, saved: words };
  return `/side-content${list.address}`;
}

export function comeBack(page: ListPage = "side-content"): Pick<Left, "id" | "y" | "saved"> | null {
  const was = left;
  left = null;
  return was !== null && was.page === page && was.address === window.location.search ? was : null;
}

/** The list the story was opened from, so "back" is that list as it was left; null for none. */
export function cameFrom(): ListPage | null {
  return left?.page ?? null;
}
