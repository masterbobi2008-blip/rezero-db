// What the Log page shows when the server can't be reached (phase 26, Bobi's pick: "last kept
// view, checked on send"). The server makes every line, message and number of the page, so
// offline there are none: the page says so, keeps what was typed, and Save puts the session in
// the outbox, where the server checks it when it is sent. Nothing here works out a page, a sum
// or a rule; it only says "not checked yet" and, for what is typed, whether anything is missing.
import type { ListEntry, LogForm, SessionPreview } from "./model";

/** The words of the offline note beside "This session" (the design's, docs/design/log-reading-picks.md). */
export const offlineNote = "You’re offline. This session waits on this device until you’re back.";

/** In place of the live line: nothing was worked out. */
export const offlineHint = "The pages are checked when it’s sent.";

/** What `firstPage` and `nextPage` hold for an item the server hasn't described since the page opened. */
export const unknownPage = 0;

/** What is missing before a session can be kept: only that something was typed, never whether it is right. */
export function missingOffline(
  form: LogForm,
): Partial<Record<"from" | "to" | "title" | "pages", string>> {
  const missing: Partial<Record<"from" | "to" | "title" | "pages", string>> = {};
  if (form.from.trim() === "") missing.from = "Enter the page you start from.";
  if (form.to.trim() === "") missing.to = "Enter the page you reached.";
  if (form.work === "other") {
    if (form.otherTitle.trim() === "") missing.title = "Type what you read.";
    if (form.otherPages.trim() === "") missing.pages = "Enter how many pages it has.";
  }
  return missing;
}

/**
 * The page's answer when there is no server: the last one for the same item (its lines, "of 258"),
 * or the list's own words for another item, and no live line, thread, quick buttons or steps.
 */
export function offlinePreview(
  last: { work: string; preview: SessionPreview },
  form: LogForm,
  entry: ListEntry | undefined,
  tried: boolean,
): SessionPreview {
  const same = last.work === form.work;
  const missing = missingOffline(form);
  const shown = tried ? missing : {};
  const problems = Object.keys(shown).length;
  const title =
    form.work === "other"
      ? form.otherTitle.trim() || "Something else"
      : (entry?.title ?? last.preview.item.title);
  return {
    item: same
      ? last.preview.item
      : {
          title,
          statusText: entry?.meta ?? "",
          reading: entry?.reading ?? false,
          firstPage: unknownPage,
          nextPage: unknownPage,
        },
    ofLast: same ? last.preview.ofLast : "",
    errors: shown,
    problemCount: problems,
    problemLine: problems > 0 ? "Fix the problem above to save." : undefined,
    complete: false,
    hint: offlineHint,
    notes: [{ kind: "offline", text: offlineNote }],
    saveLabel: "Save session",
    // Pressing Save with something missing says what; otherwise it keeps the session.
    saveAllowed: Object.keys(missing).length === 0,
    reachesEnd: false,
    autoReading: false,
    quick: [],
    steps: { back: unknownPage, forward: unknownPage },
    endReason: "",
    completion: { pagesLine: "", text: "" },
    title,
    isOther: form.work === "other",
  };
}
