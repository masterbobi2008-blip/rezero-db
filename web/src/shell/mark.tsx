import { useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { SheetView } from "../api/calls";
import { cx } from "../components/cx";
import { useNews } from "./prefs";

export interface Mark {
  red: boolean;
  words: string;
}

/**
 * The dot on the way to Settings, with its words for a screen reader (phase 76): red while the line
 * at the top of Settings is red, else the plain one for something new. `keep-up.ts` asks for the
 * line; this only reads what is known, so no page waits for it.
 */
export function useMark(): Mark | undefined {
  const client = useQueryClient();
  const line = useSyncExternalStore(
    (told) => client.getQueryCache().subscribe(told),
    () => client.getQueryData<SheetView>(["sheet"])?.line,
  );
  const news = useNews();
  if (line?.problem === true) return { red: true, words: line.title };
  return news ? { red: false, words: "Something new" } : undefined;
}

/** The dot itself, in the corner of what it belongs to. */
export function Dot({ red, words, id }: Mark & { id?: string }) {
  return (
    <span
      id={id}
      className={cx(
        "absolute top-2 right-2 size-2.5 rounded-full",
        red ? "bg-danger" : "bg-action-edge",
      )}
    >
      <span className="sr-only">{words}</span>
    </span>
  );
}
