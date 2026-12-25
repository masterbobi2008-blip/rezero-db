// Coming back from a story (phase 31, Bobi's picks 22A): where the list was when a story was
// opened from it. Kept in memory only, and used once, and only for the same address.

interface Left {
  id: string;
  y: number;
  address: string;
}

let left: Left | null = null;

export function leaveFor(id: string): void {
  left = { id, y: window.scrollY, address: window.location.search };
}

export function comeBack(): { id: string; y: number } | null {
  const was = left;
  left = null;
  return was !== null && was.address === window.location.search ? was : null;
}

/** Whether the story was opened from the list, so "back" is the list as it was left. */
export function cameFromList(): boolean {
  return left !== null;
}
