import { useLayoutEffect, type RefObject } from "react";
import type { RubricView } from "../../api/calls";
import type { Size } from "./RubricPage";

// The opening (16B): the parts stand first, then the words Top, Mid, Low and Craft fly from their
// plates into the formula. Which part is the Top is as in the story rated last. Only transform and
// opacity move, through the browser's own animations, so nothing waits for them.

const starts = 950;
const apart = 120;
const lasts = 700;

export function useFlight(
  root: RefObject<HTMLElement | null>,
  arriving: boolean,
  view: RubricView,
  size: Size,
): void {
  useLayoutEffect(() => {
    const box = root.current;
    if (!arriving || box === null) return;
    const latest = view.stories.find((s) => s.id === view.latest);
    const places = ["Top", "Mid", "Low"] as const;
    const flights: Animation[] = [];
    [...places, "Craft" as const].forEach((term, i) => {
      const to = box.querySelector<HTMLElement>(`[data-term="${term}"]`);
      const given = latest?.parts.findIndex((p) =>
        term === "Craft" ? p.place === "" : p.place === term,
      );
      const from = box.querySelector<HTMLElement>(`[data-part="${String(given ?? i)}"]`);
      // A browser (or a test) without them simply shows the formula.
      if (to === null || from === null || typeof to.animate !== "function") return;
      const a = from.getBoundingClientRect();
      const b = to.getBoundingClientRect();
      const move = `translate(${String(a.left - b.left)}px, ${String(a.top - b.top)}px) scale(0.6)`;
      flights.push(
        to.animate(
          [
            { transform: move, opacity: 0 },
            { opacity: 1, offset: 0.35 },
            { transform: "none", opacity: 1 },
          ],
          {
            duration: lasts,
            delay: starts + i * apart,
            easing: "cubic-bezier(0.22, 0.8, 0.24, 1)",
            fill: "backwards",
          },
        ),
      );
    });
    return () => {
      for (const f of flights) f.cancel();
    };
    // The opening plays once, for what stands there when it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arriving, size]);
}
