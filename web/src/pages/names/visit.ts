// What this device remembers for Characters and Locations: who was looked at last (in this
// browser), and whether the full opening has played in this visit (in memory only).

const key = (kind: string) => `rezero.${kind}.last`;

export function lastOpened(kind: string): string | undefined {
  try {
    return window.localStorage.getItem(key(kind)) ?? undefined;
  } catch {
    return undefined; // storage blocked: nobody is open on arrival
  }
}

export function rememberOpened(kind: string, id: string): void {
  try {
    window.localStorage.setItem(key(kind), id);
  } catch {
    // storage blocked: nobody is open on arrival
  }
}

const opened = new Set<string>();
export const hasOpened = (kind: string): boolean => opened.has(kind);
export function markOpened(kind: string): void {
  opened.add(kind);
}
/** For tests: a new visit. */
export function forgetVisit(): void {
  opened.clear();
}
