import { useState } from "react";

/** The numbering of "Day numbers": the whole journey's, or the arc's own. */
export type Numbering = "whole" | "own";

// Kept in this browser only; it holds for everything that opens (the quick round, 8).
const key = "rezero.journey.numbering";

function stored(): Numbering {
  try {
    return window.localStorage.getItem(key) === "own" ? "own" : "whole";
  } catch {
    return "whole"; // storage blocked: the default applies
  }
}

export function useNumbering(): [Numbering, (next: Numbering) => void] {
  const [numbering, setNumbering] = useState(stored);
  return [
    numbering,
    (next) => {
      setNumbering(next);
      try {
        window.localStorage.setItem(key, next);
      } catch {
        // storage blocked: the choice lasts until the page closes
      }
    },
  ];
}
