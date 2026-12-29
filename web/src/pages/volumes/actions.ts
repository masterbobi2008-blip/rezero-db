// The saves of a volume's page (phase 45). The server decides, moves and words everything; this
// asks, shows its answer and says what it said, with Undo. It lives apart from the page, which
// may be another volume's by the time Undo is pressed.
import type { QueryClient } from "@tanstack/react-query";
import {
  changeVolume,
  placeStory,
  putStoryBack,
  queueVolume,
  type VolumeResult,
} from "../../api/calls";
import { type Schemas } from "../../api/client";
import { newOpId } from "../../api/opId";
import { volumeQuery } from "../../api/page-queries";
import { snackbar } from "../../components/Snackbar";

const undoTime = 10_000;
const again = "Check your connection and try again.";

/** What a save gave the page: done, refused with a reason for each field, or not saved. */
export type Outcome =
  | { kind: "saved" }
  | { kind: "invalid"; problems: Record<string, string> }
  | { kind: "meanwhile"; words: string }
  | { kind: "failed" };

/**
 * Sends one save and shows the changed page at once. `undo` makes the snackbar's Undo from the
 * answer; `quiet` leaves a refusal to the form that asked.
 */
async function send(
  client: QueryClient,
  number: number,
  ask: () => Promise<VolumeResult>,
  failed: string,
  options: { undo?: (saved: Schemas["VolumeSaved"]) => (() => void) | undefined; quiet?: boolean },
): Promise<Outcome> {
  let result: VolumeResult;
  try {
    result = await ask();
  } catch {
    snackbar.error(`${failed} ${again}`);
    return { kind: "failed" };
  }
  const everyView = () => client.invalidateQueries({ queryKey: ["views"] });
  if (result.kind === "saved") {
    client.setQueryData(volumeQuery(number).queryKey, result.data.volume);
    const undo = options.undo?.(result.data);
    snackbar.success(
      result.data.message,
      undo === undefined ? undefined : { label: "Undo", onPress: undo },
      undo === undefined ? undefined : undoTime,
    );
    void everyView();
    return { kind: "saved" };
  }
  if (result.kind === "meanwhile") {
    // The list shows what the other device did before the words are read.
    await everyView();
    if (options.quiet !== true) snackbar.error(result.words);
    return result;
  }
  if (options.quiet !== true) snackbar.error(Object.values(result.problems)[0] ?? failed);
  return result;
}

/** Moves a story after another volume (null: after none), or adds one here. */
export function moveStory(
  client: QueryClient,
  number: number,
  story: string,
  from: number | null,
  to: number | null,
): Promise<Outcome> {
  const opId = newOpId();
  return send(
    client,
    number,
    () => placeStory(number, { opId, story, from, to }),
    "Couldn’t move the story.",
    {
      undo: ({ undo }) =>
        undo === undefined
          ? undefined
          : () => {
              const back = newOpId();
              void send(
                client,
                number,
                () => putStoryBack(number, { opId: back, undo }),
                "Couldn’t put it back.",
                {},
              );
            },
    },
  );
}

/** Puts the volume at the end of the queue; Undo takes it out again. */
export function addVolumeToQueue(client: QueryClient, number: number): Promise<Outcome> {
  const set = (queued: boolean, failed: string, undo?: () => void) => {
    const opId = newOpId();
    return send(client, number, () => queueVolume(number, { opId, queued }), failed, {
      undo: () => undo,
    });
  };
  return set(true, "Couldn’t add it to your queue.", () => {
    void set(false, "Couldn’t take it out of your queue.");
  });
}

export type VolumeValues = Schemas["VolumeEdit"];
export type VolumeField = keyof VolumeValues;

/** Saves the values that differ from the ones the form opened with. */
export function saveVolume(
  client: QueryClient,
  number: number,
  start: VolumeValues,
  values: VolumeValues,
): Promise<Outcome> {
  const fields = Object.keys(values) as VolumeField[];
  const changed = fields.filter((f) => values[f] !== start[f]);
  const only = (from: VolumeValues): Schemas["VolumeFields"] =>
    Object.fromEntries(changed.map((f) => [f, from[f]]));
  const opId = newOpId();
  return send(
    client,
    number,
    () => changeVolume(number, { opId, start: only(start), values: only(values) }),
    "Couldn’t save it.",
    { quiet: true },
  );
}
