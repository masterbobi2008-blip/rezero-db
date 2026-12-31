// The Reading Queue's other saves (phase 43). The server decides, works out every date and words
// everything; this asks, shows the queue it answers with and says what it said, with Undo.
import type { QueryClient } from "@tanstack/react-query";
import {
  addToQueue,
  removeFromQueue,
  setQueueLabel,
  setQueuePace,
  setQueuePages,
  undoInQueue,
} from "../../api/calls";
import { type QueueResult, type Schemas } from "../../api/client";
import { newOpId } from "../../api/opId";
import { queueQuery } from "../../api/queries";
import { snackbar } from "../../components/Snackbar";
import { otherViews } from "./moves";

/** The snackbar with Undo stays until the next action (the picks): long enough to be that. */
const untilTheNext = 60_000;
const again = "Check your connection and try again.";

type Saved = Schemas["QueueSaved"];

/** What a save gave the page. `words` says why not; a form shows them itself. */
export type Outcome =
  | { kind: "saved"; data: Saved }
  /** `tell` is how its words are said where no form does: a note, or an error. */
  | { kind: "refused"; words: string; tell: (words: string) => unknown }
  | { kind: "failed" };

/** Says a save to a screen reader: the snackbar's words are read by themselves, this is the rest. */
type Say = (words: string) => void;

export function announceSaved(
  client: QueryClient,
  saved: Saved,
  opIds: { first: string; last?: string },
  say: Say,
): void {
  const undo = saved.canUndo
    ? {
        label: "Undo",
        onPress: () => {
          void undoSaves(client, opIds, say);
        },
      }
    : undefined;
  snackbar.success(saved.message, undo, undo === undefined ? undefined : untilTheNext);
  say(saved.said.slice(saved.message.length + 1).trim());
}

async function send(
  client: QueryClient,
  ask: () => Promise<QueueResult>,
  failed: string,
  options: { opIds: { first: string }; say: Say; quiet?: boolean },
): Promise<Outcome> {
  let result: QueueResult;
  try {
    result = await ask();
  } catch {
    snackbar.error(`${failed} ${again}`);
    return { kind: "failed" };
  }
  const { queryKey } = queueQuery;
  if (result.kind === "saved") {
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, result.data.queue);
    announceSaved(client, result.data, options.opIds, options.say);
    otherViews(client);
    return { kind: "saved", data: result.data };
  }
  const words =
    result.kind === "meanwhile" ? result.words : (Object.values(result.problems)[0] ?? failed);
  // The list shows what the other device did before the words are read.
  if (result.kind === "meanwhile") await client.invalidateQueries({ queryKey });
  // The queue is as he wanted it already, or another device was first: a note, not an error.
  const already = result.kind === "meanwhile";
  const tell = (w: string) => (already ? snackbar.note(w) : snackbar.error(w));
  if (options.quiet !== true) tell(words);
  return { kind: "refused", words, tell };
}

/** Undoes a save, or several moves of one item in a row (`last` is the last of them). */
export function undoSaves(
  client: QueryClient,
  saves: { first: string; last?: string },
  say: Say,
): Promise<Outcome> {
  const opId = newOpId();
  return send(
    client,
    () => undoInQueue({ opId, first: saves.first, last: saves.last ?? saves.first }),
    "Couldn’t put it back.",
    { opIds: { first: opId }, say },
  );
}

export type What = Omit<Schemas["QueueAdd"], "opId" | "after">;

export function addItem(
  client: QueryClient,
  after: string | null,
  what: What,
  say: Say,
  quiet = false,
): Promise<Outcome> {
  const opId = newOpId();
  return send(
    client,
    () => addToQueue({ opId, after, ...what }),
    "Couldn’t add it to your queue.",
    { opIds: { first: opId }, say, quiet },
  );
}

export function removeItem(client: QueryClient, item: string, say: Say): Promise<Outcome> {
  const opId = newOpId();
  return send(client, () => removeFromQueue(item, opId), "Couldn’t remove it.", {
    opIds: { first: opId },
    say,
  });
}

export function savePages(
  client: QueryClient,
  item: string,
  start: string,
  pages: string,
  say: Say,
): Promise<Outcome> {
  const opId = newOpId();
  return send(
    client,
    () => setQueuePages(item, { opId, start, pages }),
    "Couldn’t save the pages.",
    { opIds: { first: opId }, say, quiet: true },
  );
}

export function saveLabel(
  client: QueryClient,
  item: string,
  start: string,
  label: string,
  say: Say,
): Promise<Outcome> {
  const opId = newOpId();
  return send(
    client,
    () => setQueueLabel(item, { opId, start, label }),
    "Couldn’t save the label.",
    { opIds: { first: opId }, say, quiet: true },
  );
}

export function savePace(client: QueryClient, pace: string, say: Say): Promise<Outcome> {
  const opId = newOpId();
  return send(client, () => setQueuePace({ opId, pace }), "Couldn’t save the pace.", {
    opIds: { first: opId },
    say,
    quiet: true,
  });
}
