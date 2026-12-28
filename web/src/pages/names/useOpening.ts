import { useEffect, useState } from "react";
import { hasOpened, markOpened } from "./visit";

/**
 * How a page of Explore arrives: with its full opening the first time in a visit, quickly after
 * that. It is over after `lasts` milliseconds, or at the first press: nothing waits for it.
 */
export function useOpening(kind: string, ready: boolean, lasts: number): "full" | "quick" | "done" {
  const [opening, setOpening] = useState<"full" | "quick" | "done">(() =>
    hasOpened(kind) ? "quick" : "full",
  );
  useEffect(() => {
    if (!ready || opening === "done") return;
    markOpened(kind);
    const end = () => {
      setOpening("done");
    };
    const timer = window.setTimeout(end, lasts);
    const ends = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const e of ends) window.addEventListener(e, end, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of ends) window.removeEventListener(e, end);
    };
  }, [ready, opening, kind, lasts]);
  return opening;
}
