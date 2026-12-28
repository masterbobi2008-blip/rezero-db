// Whether Journey's full opening has played in this visit to the app (phase 49). In memory only.
let opened = false;

export const hasOpened = (): boolean => opened;

export function markOpened(): void {
  opened = true;
}

/** For tests: a new visit. */
export function forgetVisit(): void {
  opened = false;
}
