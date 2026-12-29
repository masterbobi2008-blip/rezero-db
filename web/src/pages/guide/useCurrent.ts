import { useCallback, useEffect, useRef, useState } from "react";

const headingOf = (id: string) => document.getElementById(`gd-h-${id}`);

/** How far down the screen a topic may stand to be the current one. */
function line(): number {
  const padding = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
  return (Number.isNaN(padding) ? 80 : padding) + 40;
}

/**
 * Which topic stands at the top of the screen, and the way to another one. On the way to a chosen
 * topic the ones that pass by don't count: the chosen one is current from the press on.
 */
export function useCurrent(ids: readonly string[], first: string) {
  const [current, setCurrent] = useState(first);
  const going = useRef<{ id: string; timer: number }>(undefined);

  const arrive = useCallback(() => {
    if (going.current === undefined) return;
    window.clearTimeout(going.current.timer);
    going.current = undefined;
  }, []);

  useEffect(() => {
    const look = () => {
      if (going.current !== undefined) return;
      const top = line();
      let here = ids[0] ?? "";
      for (const id of ids) {
        const heading = headingOf(id);
        if (heading !== null && heading.getBoundingClientRect().top <= top) here = id;
      }
      setCurrent(here);
    };
    // His own hand ends the way at once.
    const ends = ["wheel", "touchmove"] as const;
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("scrollend", arrive);
    for (const e of ends) window.addEventListener(e, arrive, { passive: true });
    return () => {
      window.removeEventListener("scroll", look);
      window.removeEventListener("scrollend", arrive);
      for (const e of ends) window.removeEventListener(e, arrive);
      arrive();
    };
  }, [ids, arrive]);

  /** Scrolls to a topic's heading and says it is the current one. */
  const go = useCallback(
    (id: string, smooth: boolean) => {
      arrive();
      setCurrent(id);
      going.current = { id, timer: window.setTimeout(arrive, 1500) };
      headingOf(id)?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "instant" });
    },
    [arrive],
  );
  return { current, go };
}

/** The focus goes to a topic's heading, once a sheet that is closing has let go of it. */
export function focusTopic(id: string, tries = 90): void {
  if (tries > 0 && document.querySelector(".gd-sheet") !== null) {
    requestAnimationFrame(() => {
      focusTopic(id, tries - 1);
    });
    return;
  }
  headingOf(id)?.focus({ preventScroll: true });
}
