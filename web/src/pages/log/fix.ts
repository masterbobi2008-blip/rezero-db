// Fixing a session the server refused (phase 26): the form it was saved with, read back from the
// outbox, so "Fix it" opens Log reading with every detail in place. The session's day was fixed
// when it was logged, so it opens as that Other date.
import { useEffect, useState } from "react";
import type { ReadingSessionSave } from "../../api/client";
import type { Entry } from "../../sw/outbox";
import { openStore } from "../../sw/store";
import type { LogForm } from "./model";

/** The form a kept session was saved with, or undefined when its text isn't a save. */
export function formOf(entry: Entry): LogForm | undefined {
  try {
    const b = JSON.parse(entry.body) as Partial<ReadingSessionSave>;
    if (typeof b.work !== "string") return undefined;
    return {
      work: b.work,
      from: b.from ?? "",
      to: b.to ?? "",
      dateMode: "other",
      otherDate: b.otherDate ?? "",
      reread: b.reread === true,
      estimated: b.estimated === true,
      notes: typeof b.notes === "string" ? b.notes : "",
      otherTitle: b.otherTitle ?? "",
      otherPages: b.otherPages ?? "",
    };
  } catch {
    return undefined;
  }
}

export type Fixing = { state: "none" } | { state: "loading" } | { state: "found"; form: LogForm };

/** Reads the refused session named in the address (`?fix=`); "none" when there isn't one any more. */
export function useFixing(opId: string | undefined): Fixing {
  const [found, setFound] = useState<{ opId: string; form: LogForm | undefined } | undefined>();
  useEffect(() => {
    if (opId === undefined) return undefined;
    let current = true;
    void openStore()
      .then((store) => store.get(opId))
      .then((entry) => {
        if (current) setFound({ opId, form: entry === undefined ? undefined : formOf(entry) });
      })
      .catch(() => {
        if (current) setFound({ opId, form: undefined });
      });
    return () => {
      current = false;
    };
  }, [opId]);
  if (opId === undefined) return { state: "none" };
  if (found?.opId !== opId) return { state: "loading" };
  return found.form === undefined ? { state: "none" } : { state: "found", form: found.form };
}
