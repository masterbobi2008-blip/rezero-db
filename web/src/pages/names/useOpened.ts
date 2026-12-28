import { useEffect, useRef, useState } from "react";
import type { NamesSearch } from "./address";
import { lastOpened, rememberOpened } from "./visit";

/**
 * Who is open on a page of Explore, and the ways in and out: a press opens (a step for the Back
 * button), another one swaps, the same one, Escape and Back close.
 */
export function useOpened<T extends { id: string }>({
  kind,
  list,
  openId,
  laptop,
  busy,
  onChange,
  onClosed,
  onFocus,
}: {
  /** What the device remembers the last one under. */
  kind: string;
  list: readonly T[];
  /** The open one's ID in the address. */
  openId: string | undefined;
  laptop: boolean;
  /** Something nearer takes the Escape key. */
  busy: boolean;
  onChange: (next: Pick<NamesSearch, "open" | "stories">, step?: boolean) => void;
  /** Leaves the step that opened a sheet, or takes the open one out of the address. */
  onClosed: (step: boolean) => void;
  /** Gives the focus back to the one that was open. */
  onFocus: (id: string) => void;
}) {
  // On the laptop the one looked at last is open on arrival, until another is opened or it is closed:
  // then the address alone says who is open, so Back closes.
  const [last, setLast] = useState(() => lastOpened(kind));
  const id = openId ?? (laptop ? last : undefined);
  const open = list.find((c) => c.id === id);
  // Opened by a press on this page: the step can be taken back.
  const stepped = useRef(false);

  const show = (next: string, step: boolean) => {
    rememberOpened(kind, next);
    setLast(undefined);
    onChange({ open: next, stories: undefined }, step);
  };
  const close = () => {
    setLast(undefined);
    onClosed(!laptop && stepped.current);
    stepped.current = false;
    if (laptop && id !== undefined) onFocus(id);
  };
  const press = (next: string) => {
    if (open?.id === next) {
      close();
      return;
    }
    if (open === undefined) stepped.current = true;
    show(next, open === undefined);
  };

  // Escape closes the panel, unless something nearer takes the key (a menu, a window, the search).
  const closing = useRef(close);
  useEffect(() => {
    closing.current = close;
  });
  const escapes = laptop && open !== undefined && !busy;
  useEffect(() => {
    if (!escapes) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) closing.current();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
    };
  }, [escapes]);

  return { open, show, close, press };
}
