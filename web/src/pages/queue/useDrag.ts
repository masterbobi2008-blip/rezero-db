import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { Item } from "./model";

// Dragging a row by its grip (picks 7A, from 700 px up). The row is lifted out of the list and
// follows the pointer; a frame stands where it would land. The list's own box takes the pointer,
// because the row that was pressed leaves its place. Places are measured from the layout, not from
// where a sliding row is at the moment.

export interface Lifted {
  item: Item;
  /** The item it would stand after. */
  after: string;
  left: number;
  width: number;
  height: number;
}

/** The lifted row, drawn by the page. */
export const flyId = "rq-fly";

/** How near the top and bottom edges the page starts to scroll by itself, and how fast. */
const edgeTop = 150;
const edgeBottom = 90;
const speed = 12;

function topIn(el: HTMLElement, root: HTMLElement): number {
  let top = 0;
  let at: HTMLElement | null = el;
  while (at !== null && at !== root) {
    top += at.offsetTop;
    at = at.offsetParent as HTMLElement | null;
  }
  return top;
}

export function useDrag(options: {
  root: RefObject<HTMLElement | null>;
  /** The current item: nothing lands before it. */
  first: string | undefined;
  onStart: (item: Item) => void;
  onDrop: (item: Item, after: string) => void;
}) {
  const { root, first } = options;
  const [lifted, setLifted] = useState<Lifted>();
  const pointer = useRef({ y: 0, grab: 0 });
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const place = () => {
    const box = root.current;
    if (box === null) return;
    const top = pointer.current.y - pointer.current.grab;
    // Moved without drawing the page again.
    const fly = document.getElementById(flyId);
    if (fly !== null) fly.style.translate = `0 ${String(top)}px`;
    setLifted((now) => {
      if (now === undefined || first === undefined) return now;
      const middle = top + now.height / 2 - box.getBoundingClientRect().top;
      let after = first;
      for (const el of box.querySelectorAll<HTMLElement>("[data-place]")) {
        if (topIn(el, box) + el.offsetHeight / 2 <= middle) after = el.dataset.place ?? after;
      }
      return after === now.after ? now : { ...now, after };
    });
  };
  const placeNow = useRef(place);
  useEffect(() => {
    placeNow.current = place;
  });

  const active = lifted !== undefined;
  useEffect(() => {
    if (!active) return;
    placeNow.current();
    let frame = 0;
    const scroll = () => {
      const { y } = pointer.current;
      const by = y < edgeTop ? -speed : y > window.innerHeight - edgeBottom ? speed : 0;
      if (by !== 0) {
        window.scrollBy(0, by);
        placeNow.current();
      }
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setLifted(undefined);
    };
    window.addEventListener("keydown", escape);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", escape);
    };
  }, [active]);

  return {
    lifted,
    /** On the grip. `before` is the item it stands after now. */
    lift: (e: PointerEvent<HTMLElement>, item: Item, before: string) => {
      const row = e.currentTarget.closest<HTMLElement>("[data-place]");
      const box = root.current;
      if (e.button !== 0 || row === null || box === null) return;
      e.preventDefault();
      const r = row.getBoundingClientRect();
      pointer.current = { y: e.clientY, grab: e.clientY - r.top };
      box.setPointerCapture(e.pointerId);
      options.onStart(item);
      setLifted({
        item,
        after: before,
        left: r.left,
        width: r.width,
        height: Math.min(r.height, 58),
      });
    },
    /** On the list's box. */
    handlers: {
      onPointerMove: (e: PointerEvent) => {
        if (!active) return;
        pointer.current.y = e.clientY;
        place();
      },
      onPointerUp: () => {
        if (lifted === undefined) return;
        setLifted(undefined);
        latest.current.onDrop(lifted.item, lifted.after);
      },
      onPointerCancel: () => {
        setLifted(undefined);
      },
    },
  };
}
