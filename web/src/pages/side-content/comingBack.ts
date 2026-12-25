// Coming back from a story (phase 31, Bobi's picks 22A): where the list was when a story was
// opened from it. Kept in memory only, and used once, and only for the same address.

interface Left {
  id: string;
  y: number;
  address: string;
  /** After a save (phase 36): what the list says, and the row is brought into view. */
  saved?: string;
}

let left: Left | null = null;
/** Where the list was last left, for a save to come back to. */
let list = { y: 0, address: "" };

export function leaveList(): void {
  list = { y: window.scrollY, address: window.location.search };
}

export function leaveFor(id: string): void {
  leaveList();
  left = { id, ...list };
}

/**
 * A story was saved on the form (picks 12B): the list comes back where it was, with the story's
 * row glowing and `words` in the snackbar. Returns the list's address.
 */
export function arriveWith(id: string, words: string): string {
  left = { id, ...list, saved: words };
  return `/side-content${list.address}`;
}

export function comeBack(): Omit<Left, "address"> | null {
  const was = left;
  left = null;
  return was !== null && was.address === window.location.search ? was : null;
}

/** Whether the story was opened from the list, so "back" is the list as it was left. */
export function cameFromList(): boolean {
  return left !== null;
}
