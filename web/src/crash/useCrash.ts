import { useEffect, useState } from "react";
import { ApiProblem } from "../api/client";
import { newErrorId } from "./errorId";
import { errorTypeOf, kindOf, pagePattern, reportCrash, type CrashKind } from "./report";

/**
 * What the crash panel shows: the ID and what became of the report.
 * - "sending": on its way;
 * - "reported": in the log under this ID;
 * - "not-reported": the API couldn't take it (no connection);
 * - "held": signed out, so the report waits in this tab and goes out after
 *   sign-in (phase 12);
 * - "in-log": an API problem that already carries its ID (nothing sent).
 */
export interface CrashState {
  errorId: string;
  status: "sending" | "reported" | "held" | "not-reported" | "in-log";
}

// One ID per error, however often React draws the panel.
const ids = new WeakMap<object, string>();

function idFor(error: unknown): string {
  if (typeof error !== "object" || error === null) return newErrorId();
  let id = ids.get(error);
  if (id === undefined) {
    id = newErrorId();
    ids.set(error, id);
  }
  return id;
}

/** Gives a crash its ID at once and reports it once (pick 4a). */
export function useCrash(
  error: unknown,
  caughtAs: CrashKind,
  routeId: string | undefined,
): CrashState {
  const [state, setState] = useState<CrashState>(() =>
    error instanceof ApiProblem && error.errorId !== undefined
      ? { errorId: error.errorId, status: "in-log" }
      : { errorId: idFor(error), status: "sending" },
  );
  useEffect(() => {
    if (state.status !== "sending") return;
    let live = true;
    void reportCrash({
      errorId: state.errorId,
      kind: kindOf(error, caughtAs),
      errorType: errorTypeOf(error),
      page: pagePattern(routeId),
    }).then((outcome) => {
      if (!live) return;
      setState(
        outcome.reported
          ? { errorId: outcome.errorId, status: "reported" }
          : { errorId: state.errorId, status: outcome.held === true ? "held" : "not-reported" },
      );
    });
    return () => {
      live = false;
    };
  }, [error, caughtAs, routeId, state.errorId, state.status]);
  return state;
}
