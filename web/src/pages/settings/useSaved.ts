import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** What a save came to: saved, or another device had changed the value meanwhile. */
export type Outcome<T> = { kind: "saved" } | { kind: "changed"; there: T };

/** The server said no, in its own words. */
export class SettingRefused extends Error {}

/** How long `Saved` stands beside a setting. */
const savedTime = 2600;

export interface Saved<T> {
  /** What the control shows: what was chosen while it is on its way, else what is stored. */
  value: T;
  state: "idle" | "saving" | "saved" | "failed";
  /** The server's own reason for a no. */
  refused?: string;
  /** Changed on another device: the value there, while this device's choice waits for an answer. */
  there?: T;
  choose: (value: T) => void;
  /** Sends what couldn't be saved once more. */
  again: () => void;
  /** Takes the other device's value. */
  takeTheirs: () => void;
}

/**
 * One setting that saves at once (5A of the picks). Choosing again while a save is on its way sends
 * only the last choice after it. A save that fails gives the stored value back.
 */
export function useSaved<T extends string | number | boolean>(
  stored: T,
  send: (to: T, from: T) => Promise<Outcome<T>>,
): Saved<T> {
  const [chosen, setChosen] = useState<T>();
  const [state, setState] = useState<Saved<T>["state"]>("idle");
  const [refused, setRefused] = useState<string>();
  const [there, setThere] = useState<T>();
  const next = useRef<T>(undefined);
  const tried = useRef<T>(undefined);
  const busy = useRef(false);
  const latest = useRef({ stored, send });
  useLayoutEffect(() => {
    latest.current = { stored, send };
  });

  useEffect(() => {
    if (state !== "saved") return;
    const timer = window.setTimeout(() => {
      setState("idle");
    }, savedTime);
    return () => {
      window.clearTimeout(timer);
    };
  }, [state]);

  const choose = useCallback((value: T) => {
    next.current = value;
    setChosen(value);
    setThere(undefined);
    setRefused(undefined);
    if (busy.current) return;
    busy.current = true;
    setState("saving");
    void (async () => {
      let from = latest.current.stored;
      try {
        while (next.current !== undefined) {
          const to = next.current;
          tried.current = to;
          next.current = undefined;
          const outcome = await latest.current.send(to, from);
          if (outcome.kind === "changed") {
            next.current = undefined;
            setThere(outcome.there);
            setState("idle");
            return;
          }
          from = to;
        }
        setChosen(undefined);
        setState("saved");
      } catch (error) {
        next.current = undefined;
        if (error instanceof SettingRefused) {
          setRefused(error.message); // the refused value stays there with its reason
          setState("idle");
        } else {
          setChosen(undefined);
          setState("failed");
        }
      } finally {
        busy.current = false;
      }
    })();
  }, []);

  return {
    value: chosen ?? stored,
    state,
    refused,
    there,
    choose,
    again: () => {
      if (tried.current !== undefined) choose(tried.current);
    },
    takeTheirs: () => {
      setThere(undefined);
      setChosen(undefined);
    },
  };
}
