import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchQueuePlaces } from "../../api/calls";
import { type QueueView, type Schemas } from "../../api/client";
import type { MotionLevel } from "../../shell/prefs";
import { flat, type Places } from "./model";

/** How long a mark stands before it fades, and the fade (the picks' Motion table). */
export const markTime = 6000;
const fadeTime = 600;

export interface Marks {
  of: ReadonlyMap<string, Schemas["QueueMark"]>;
  fading: boolean;
}

const noMarks: Marks = { of: new Map(), fading: false };

function marksIn(view: QueueView | undefined): Marks {
  const of = new Map<string, Schemas["QueueMark"]>();
  for (const item of view === undefined ? [] : flat(view)) {
    if (item.mark !== undefined) of.set(item.id, item.mark);
  }
  return of.size === 0 ? noMarks : { of, fading: false };
}

/** The marks of the last answer that had any; they fade after six seconds. */
export function useMarks(view: QueueView | undefined, motion: MotionLevel): Marks {
  const [seen, setSeen] = useState(view);
  const [marks, setMarks] = useState(() => marksIn(view));
  if (view !== seen) {
    setSeen(view);
    const next = marksIn(view);
    if (next !== noMarks) setMarks(next);
  }
  useEffect(() => {
    if (marks.of.size === 0) return;
    const fade = window.setTimeout(() => {
      setMarks((m) => (m.of === marks.of ? { ...m, fading: true } : m));
    }, markTime);
    const gone = window.setTimeout(
      () => {
        setMarks((m) => (m.of === marks.of ? noMarks : m));
      },
      markTime + (motion === "off" ? 0 : fadeTime),
    );
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [marks.of, motion]);
  return marks;
}

/** The date an item would have at each place; empty until the server has said, and offline. */
export function usePlaces(id: string | undefined, version: string, offline: boolean): Places {
  const { data } = useQuery({
    queryKey: ["views", "queue-places", id ?? "", version],
    queryFn: () => fetchQueuePlaces(id ?? ""),
    enabled: id !== undefined && !offline,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  return useMemo(
    () => new Map(offline ? [] : data?.places.map((p) => [p.after, p.date])),
    [data, offline],
  );
}

/** Moves the focus once the page has drawn what it was asked to: the first of these that is there. */
export function useFocusNext(): (...selectors: string[]) => void {
  const timer = useRef(0);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );
  return (...selectors) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      for (const selector of selectors) {
        const found = document.querySelector<HTMLElement>(selector);
        if (found === null) continue;
        found.focus({ preventScroll: true });
        found.scrollIntoView({ block: "nearest" });
        return;
      }
    }, 60);
  };
}
