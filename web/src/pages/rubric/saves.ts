// What follows a save about the rubric (phase 61): every view is asked for again, and after another
// version became Current the copies kept for offline use are renewed too, so no page shows a score of
// the version before. It lives apart from the page, which may be gone when Undo is pressed.
import type { QueryClient } from "@tanstack/react-query";
import { makeRubricCurrent, type RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { dropViewsExcept, keyOf } from "../../api/kept";
import { newOpId } from "../../api/opId";
import {
  campsQuery,
  charactersQuery,
  dailyLogQuery,
  journeyQuery,
  locationsQuery,
  rankingsQuery,
  rubricKey,
  sideContentQuery,
  statsQuery,
  volumesQuery,
} from "../../api/page-queries";
import { homeQuery, queueQuery } from "../../api/queries";
import { snackbar } from "../../components/Snackbar";
import { openStore } from "../../sw/store";
import { lost } from "../names/saving";

const undoTime = 10_000;

/** Asks for every view again; Rubric's new answer, or nothing when it didn't come. */
export function refresh(client: QueryClient): Promise<RubricView | undefined> {
  return refreshed<RubricView>(client, rubricKey);
}

/** The same with the answer of another page of the rubric. */
export async function refreshed<T>(
  client: QueryClient,
  key: readonly unknown[],
): Promise<T | undefined> {
  await client.invalidateQueries({ queryKey: ["views"] });
  return client.getQueryState(key)?.status === "success" ? client.getQueryData<T>(key) : undefined;
}

const kept = [
  homeQuery,
  sideContentQuery,
  rankingsQuery,
  statsQuery,
  queueQuery,
  volumesQuery,
  journeyQuery,
  dailyLogQuery,
  charactersQuery,
  locationsQuery,
  campsQuery,
];

/** Another version is Current: the old copies go, and the lists this device had are fetched anew. */
async function renew(client: QueryClient): Promise<void> {
  const store = await openStore().catch(() => undefined);
  const had = new Set<string>();
  for (const { queryKey } of kept) {
    const copy = await store?.getView(keyOf(queryKey)).catch(() => undefined);
    if (copy !== undefined) had.add(keyOf(queryKey));
  }
  await dropViewsExcept(rubricKey);
  await refresh(client);
  for (const query of kept) {
    if (had.has(keyOf(query.queryKey))) {
      await client.query(query as never).catch(() => undefined); // offline again: asked when opened
    }
  }
}

/** After "Make Current": the pages follow, and Undo puts everything back. */
export function madeCurrent(client: QueryClient, saved: Schemas["RubricSaved"]): Promise<void> {
  const { undo, message } = saved;
  snackbar.success(
    message,
    undo === undefined ? undefined : { label: "Undo", onPress: () => void putBack(client, undo) },
    undoTime,
  );
  return renew(client);
}

async function putBack(client: QueryClient, undo: Schemas["RubricUndo"]): Promise<void> {
  const { code, ...rest } = undo;
  try {
    const result = await makeRubricCurrent(code, { ...rest, opId: newOpId(), undo: true });
    if (result.kind === "saved") {
      snackbar.success(result.data.message);
      await renew(client);
      return;
    }
    await refresh(client);
    if (result.kind === "refused") snackbar.note(result.words);
    else snackbar.error(Object.values(result.problems)[0] ?? lost);
  } catch {
    snackbar.error(lost);
  }
}
