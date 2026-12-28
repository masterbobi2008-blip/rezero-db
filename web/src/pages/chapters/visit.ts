import { useEffect } from "react";

// How the chapter map editor is opened and left (phase 47). What it was opened for travels with the
// step in the history, so the address stays clean; leaving it lands on the volume's or the story's
// chapters, wherever that page had been scrolled.

export interface OpenedFor {
  /** The part whose field gets the cursor (`Add start page`, `Fix the pages`), by its place. */
  part?: number;
  /** Opened by `Track chapters`: the switch is already on. */
  track?: boolean;
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The editor was opened from the volume or the story, so leaving is a step back. */
    chapters?: OpenedFor;
    /** The volume opens with its edit form (`Change these on Volume 6`). */
    editVolume?: boolean;
  }
}

let returning = false;

/** The next volume or story to show scrolls to its chapters. */
export function returnToChapters(): void {
  returning = true;
}

export function stayInEditor(): void {
  returning = false;
}

/** On the volume and the story: back from the editor, the page stands at its chapters. */
export function useReturnToChapters(ready: boolean, heading: string): void {
  useEffect(() => {
    if (!ready || !returning) return;
    // After the router has put the scroll back where it was.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        returning = false;
        const el = document.getElementById(heading);
        el?.scrollIntoView({ block: "start" });
        el?.focus({ preventScroll: true });
      });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [ready, heading]);
}
