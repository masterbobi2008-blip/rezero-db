import { useRef, useState } from "react";
import type { NameResult } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { newOpId } from "../../api/opId";

type Refused = Extract<NameResult, { kind: "refused" }>;

/** Said when a save didn't get through at all. */
export const lost = "Couldn’t save. Check your connection and try again.";

/** What became of a save: `R` is the refusal of the page that asked. */
type Result<S, R> =
  { kind: "saved"; data: S } | R | { kind: "invalid"; problems: Record<string, string> };

export interface Saving<S = Schemas["NameSaved"], R extends { kind: "refused" } = Refused> {
  busy: boolean;
  /** The server's reason for each field, by its name. */
  problems: Record<string, string>;
  refused: R | undefined;
  /** The save didn't get through. */
  failed: boolean;
  /**
   * Sends a save; answers what was saved, or nothing. A save that is sent again after the
   * connection dropped keeps its number, so the server never does it twice.
   */
  send: <B extends object>(
    body: B,
    save: (body: B & { opId: string }) => Promise<Result<S, R>>,
  ) => Promise<S | undefined>;
  /** Shows a problem the page found itself, or clears what was said. */
  say: (problems?: Record<string, string>) => void;
}

export function useSaving<
  S = Schemas["NameSaved"],
  R extends { kind: "refused" } = Refused,
>(): Saving<S, R> {
  const [state, setState] = useState<Omit<Saving<S, R>, "send" | "say">>({
    busy: false,
    problems: {},
    refused: undefined,
    failed: false,
  });
  const lastTry = useRef<{ body: string; opId: string }>(undefined);
  const idle = { busy: false, problems: {}, refused: undefined, failed: false };
  return {
    ...state,
    say: (problems = {}) => {
      setState({ ...idle, problems });
    },
    send: async (body, save) => {
      const written = JSON.stringify(body);
      const opId = lastTry.current?.body === written ? lastTry.current.opId : newOpId();
      lastTry.current = { body: written, opId };
      setState({ ...idle, busy: true });
      try {
        const result = await save({ ...body, opId });
        lastTry.current = undefined;
        if (result.kind === "saved") {
          setState(idle);
          return result.data;
        }
        setState(
          result.kind === "invalid"
            ? { ...idle, problems: result.problems }
            : { ...idle, refused: result },
        );
      } catch {
        setState({ ...idle, failed: true });
      }
      return undefined;
    },
  };
}
