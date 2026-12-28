import { useCallback, useState } from "react";

// What this device decides for Stats (phase 52): chart or table is remembered in this browser,
// and how wide a chart is says which labels fit under it.

export type As = "chart" | "table";

const key = "rezero.stats.as";

function stored(): As {
  try {
    return window.localStorage.getItem(key) === "table" ? "table" : "chart";
  } catch {
    return "chart"; // storage blocked: the default applies
  }
}

export function useAs(): [As, (next: As) => void] {
  const [as, setAs] = useState(stored);
  return [
    as,
    (next) => {
      setAs(next);
      try {
        window.localStorage.setItem(key, next);
      } catch {
        // storage blocked: the choice lasts until the page closes
      }
    },
  ];
}

/** An element's width as it is drawn, or `before` while there is none to measure. */
export function useWidth(before: number): [(el: HTMLElement | null) => void, number] {
  const [width, setWidth] = useState(0);
  const ref = useCallback((el: HTMLElement | null) => {
    if (el === null) return;
    const look = () => {
      setWidth(el.clientWidth);
    };
    look();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => {
      watch.disconnect();
    };
  }, []);
  return [ref, width > 0 ? width : before];
}

// Whether the full opening has played in this visit to the app. In memory only.
let opened = false;
export const hasOpened = (): boolean => opened;
export function markOpened(): void {
  opened = true;
}
/** For tests: a new visit. */
export function forgetVisit(): void {
  opened = false;
}
