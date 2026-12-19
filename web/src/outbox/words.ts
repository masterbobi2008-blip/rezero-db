// The words about a session waiting on the device (phase 26): its pages as typed, its day, and
// why the server refused it. Nothing is worked out here; the dates go through format.ts.
import { formatDate } from "../format/format";
import type { Entry, Problem } from "../sw/outbox";

/** The day as the contract writes it, shown in full; anything else (never sent) is shown as typed. */
export function entryDay(entry: Entry): string {
  const { date } = entry.shown;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? formatDate(date) : date;
}

/** "Pages 121–130", from what was typed. */
export function entryPages(entry: Entry): string {
  const { from, to } = entry.shown;
  return from === to || to === "" ? `Page ${from}` : `Pages ${from}–${to}`;
}

/** What the server's "no" means for the person, in plain words. */
export function refusalWords(problem: Problem): string {
  const first = problem.fields[0];
  if (first !== undefined) return first.message;
  if (problem.status === 404) return "That item isn’t there any more.";
  if (problem.status === 409) return "This was already sent with other details.";
  return "Some details need fixing.";
}
