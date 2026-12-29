// Deleting a story and taking it back (phase 34, gen 1's rules). The server does the work (the
// version check, what stands in the way, the Trash) and sends the snackbar's words; this asks,
// tells and then asks the views again. It lives apart from the page, which is gone by the time
// Undo is pressed.
import type { QueryClient } from "@tanstack/react-query";
import { deleteStory, restoreStory } from "../../api/calls";
import { newOpId } from "../../api/opId";
import { storyQuery } from "../../api/page-queries";
import { dropView } from "../../api/kept";
import { snackbar } from "../../components/Snackbar";

/** How long "Story deleted" stays: longer than usual, because it can be undone (picks). */
export const undoTime = 10_000;

const changedElsewhere = "This story was changed somewhere else. Reload the page to see it.";

async function askAgain(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: ["views"] });
}

async function restore(
  client: QueryClient,
  id: string,
  version: number,
  open: () => Promise<void>,
): Promise<void> {
  try {
    const result = await restoreStory(id, version, newOpId());
    if (result.kind !== "saved") {
      snackbar.error(result.words ?? changedElsewhere);
      await askAgain(client);
      return;
    }
    snackbar.success(result.data.message);
    await askAgain(client);
    await open();
  } catch {
    snackbar.error("Couldn’t restore the story. Check your connection and try again.");
  }
}

export interface Leaving {
  /** Goes to the list, so the deleted story's page is gone before its copies are dropped. */
  toList: () => Promise<void>;
  /** Opens the story again after Undo. */
  open: () => Promise<void>;
}

/** Moves a story to the Trash: back to the list, "Story deleted", with Undo for ten seconds. */
export async function removeStory(
  client: QueryClient,
  id: string,
  version: number,
  { toList, open }: Leaving,
): Promise<void> {
  try {
    const result = await deleteStory(id, version, newOpId());
    if (result.kind !== "saved") {
      snackbar.error(result.words ?? changedElsewhere);
      await askAgain(client);
      return;
    }
    const trashed = result.data;
    await toList();
    const { queryKey } = storyQuery(id);
    client.removeQueries({ queryKey });
    await dropView(queryKey);
    snackbar.success(
      trashed.message,
      {
        label: "Undo",
        onPress: () => {
          void restore(client, id, trashed.version, open);
        },
      },
      undoTime,
    );
    await askAgain(client);
  } catch {
    snackbar.error("Couldn’t delete the story. Check your connection and try again.");
  }
}
