// Deleting a session, taking it back (Undo) and restoring it from the Trash (phase 28, D10). One
// place for the words and the clock, shared by the Daily Log and the edit page: the server does
// the work (the version check, the Trash's 30 days, the overlap warning) and sends the snackbar's
// words; this only asks, tells and then asks the views again.
import type { QueryClient } from "@tanstack/react-query";
import { deleteReadingSession, restoreReadingSession } from "../../api/client";
import { newOpId } from "../../api/opId";
import { snackbar } from "../../components/Snackbar";

/** How long "Session deleted" stays: longer than usual, because it can be undone (picks). */
export const undoTime = 10_000;
/** How long "Session restored" stays (the usual six seconds). */
export const restoredTime = 6_000;

const changedElsewhere = "This session was changed somewhere else. Reload the page to see it.";

/** The views follow a delete or a restore: a session counts, or stops counting, in every number. */
async function askAgain(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: ["views"] });
}

/** Takes a session back from the Trash and says so (the server's words, with the overlap warning). */
export async function restoreSession(
  client: QueryClient,
  id: string,
  version: number,
): Promise<boolean> {
  try {
    const result = await restoreReadingSession(id, version, newOpId());
    if (result.kind !== "saved") {
      snackbar.error(changedElsewhere);
      await askAgain(client);
      return false;
    }
    snackbar.success(result.data.message, undefined, restoredTime);
    await askAgain(client);
    return true;
  } catch {
    snackbar.error("Couldn’t restore the session. Check your connection and try again.");
    return false;
  }
}

/** Moves a session to the Trash: "Session deleted", with Undo for ten seconds. */
export async function deleteSession(
  client: QueryClient,
  id: string,
  version: number,
): Promise<boolean> {
  try {
    const result = await deleteReadingSession(id, version, newOpId());
    if (result.kind !== "saved") {
      snackbar.error(changedElsewhere);
      await askAgain(client);
      return false;
    }
    const trashed = result.data;
    snackbar.success(
      trashed.message,
      {
        label: "Undo",
        onPress: () => {
          void restoreSession(client, trashed.id, trashed.version);
        },
      },
      undoTime,
    );
    await askAgain(client);
    return true;
  } catch {
    snackbar.error("Couldn’t delete the session. Check your connection and try again.");
    return false;
  }
}
