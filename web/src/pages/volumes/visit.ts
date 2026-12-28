// What the Volumes pages remember between themselves for one visit to the app (phase 45): the
// overview's open arcs and scroll place, so Back finds it as it was left; how tall the shelf stood,
// so it can grow or shrink into its new size; and whether the full opening has played. In memory
// only.

export type ArcKey = number | "ahead";

interface Overview {
  open: readonly ArcKey[];
  y: number;
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The volume was opened from the overview, so "All volumes" is a step back. */
    fromVolumes?: boolean;
  }
}

/** The overview as it was left, by its step in the history: only going back there finds it. */
let left: { step: string; was: Overview } | null = null;
let shelf = 0;
let opened = false;

export function leaveOverview(step: string | undefined, open: readonly ArcKey[]): void {
  left = step === undefined ? null : { step, was: { open, y: window.scrollY } };
}

export function overviewAt(step: string | undefined): Overview | null {
  return left !== null && left.step === step ? left.was : null;
}

/** The shelf's height as it was last seen, for the next page to start from. */
export function rememberShelf(height: number): void {
  shelf = height;
}

export function takeShelf(): number {
  const was = shelf;
  shelf = 0;
  return was;
}

/** Whether the full opening has played in this visit to the app. */
export const hasOpened = (): boolean => opened;

export function markOpened(): void {
  opened = true;
}

/** For tests: a new visit. */
export function forgetVisit(): void {
  left = null;
  shelf = 0;
  opened = false;
}
