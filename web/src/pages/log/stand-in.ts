// Log reading (phase 24): the stand-in for the server.
//
// THE ONE PLACE in the web app that works out a page's numbers, and only for this
// design phase. The picks' list "What the server sends ready-made" says the API
// will send all of it (the item list, the chapter map for the thread, the preview of
// every change, the quick buttons' targets, the snap table, what happens after
// Save), because React shows what the API sends and never works out a rule of
// `03` (web/CLAUDE.md, D5 S4, D7 R2). Until phase 25 there is no such API, so this
// file answers from the made-up samples, in the shapes of `model.ts`. Phase 25
// deletes it and the contract carries the shapes instead. The page never imports
// anything but these shapes and the functions below, so the swap is one file.
//
// Nothing here rounds (the lint ban stays): a percentage is left as it comes.
import { formatCount, formatDate, formatLongDate, formatWhole } from "../../format/format";
import type {
  FieldErrors,
  ItemLines,
  ListGroup,
  LogContext,
  LogForm,
  LogItem,
  Note,
  Part,
  QuickButton,
  SavedAnswer,
  SessionPreview,
  Snap,
  Thread,
  ThreadLabel,
  Warning,
} from "./model";

const dash = "–";

function whole(n: number): string {
  return formatWhole(n);
}

function pageCount(n: number): string {
  return formatCount(n, "page");
}

function span(a: number, b: number): string {
  return `${whole(a)}${dash}${whole(b)}`;
}

/** A page number typed by the person: digits only, or null. */
function readPage(text: string): number | null {
  const t = text.trim();
  return /^\d+$/.test(t) ? Number.parseInt(t, 10) : null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function isDate(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(text);
}

export function findItem(items: readonly LogItem[], id: string): LogItem {
  return items.find((i) => i.id === id) ?? items[0] ?? fallbackItem;
}

const fallbackItem: LogItem = {
  id: "none",
  kind: "other",
  title: "Something else",
  group: "other",
  status: "Not started",
  first: 1,
  last: null,
  furthest: 0,
  parts: [],
};

/** The item's next page: after the furthest page logged, or its first text page. */
function nextPageOf(item: LogItem): number {
  return item.furthest >= item.first ? item.furthest + 1 : item.first;
}

function isFinished(item: LogItem): boolean {
  return item.kind !== "other" && item.last !== null && item.furthest >= item.last;
}

// --- The item list ----------------------------------------------------------------

function listMeta(item: LogItem): string {
  if (item.kind === "other") return "Type a title";
  if (item.status === "Completed") return "Completed";
  if (item.status === "Reading") {
    if (item.last === null) return "Last page not known";
    return `${whole(Math.max(0, item.furthest - item.first + 1))} / ${whole(item.last - item.first + 1)}`;
  }
  return item.status;
}

const groupNames: readonly { key: LogItem["group"]; name: string }[] = [
  { key: "reading", name: "Being read" },
  { key: "unfinished", name: "Not finished" },
  { key: "finished", name: "Finished" },
  { key: "other", name: "Something else" },
];

/** The picker's list in its fixed order, narrowed by what was typed in the search. */
export function itemList(items: readonly LogItem[], search: string): readonly ListGroup[] {
  const q = search.trim().toLowerCase();
  return groupNames
    .map(({ key, name }) => ({
      name,
      entries: items
        .filter((i) => i.group === key && (q === "" || i.title.toLowerCase().includes(q)))
        .map((i) => ({
          id: i.id,
          title: i.title,
          meta: listMeta(i),
          reading: i.status === "Reading",
        })),
    }))
    .filter((g) => g.entries.length > 0);
}

/** The form after another item is picked: its next page (or its first, as a re-read, once finished). */
export function formForItem(item: LogItem, base: LogForm): LogForm {
  const reread = isFinished(item);
  const from = item.kind === "other" ? "1" : String(reread ? item.first : nextPageOf(item));
  return { ...base, itemId: item.id, from, to: "", reread, otherTitle: "", otherPages: "" };
}

/** The form after Re-read is turned on or off: "Pages from" goes back to the right page. */
export function formForReread(item: LogItem, base: LogForm, on: boolean): LogForm {
  return { ...base, reread: on, from: String(on ? item.first : nextPageOf(item)), to: "" };
}

// --- One item's lines -------------------------------------------------------------

function chapterOrdinal(part: Part, parts: readonly Part[]): string {
  if (!part.name.startsWith("Chapter")) return part.name;
  return `${part.name} of ${whole(parts.filter((p) => p.name.startsWith("Chapter")).length)}`;
}

/** The item row's lines: the ribbon and the chapter holding the next page. */
export function itemLines(item: LogItem, title: string): ItemLines {
  if (item.kind === "other") {
    return {
      title,
      statusText: "Moves no progress",
      reading: false,
      ribbon: null,
      chapter: null,
    };
  }
  const next = nextPageOf(item);
  const done = Math.max(0, item.furthest - item.first + 1);
  const finished = isFinished(item);
  let ribbon: string;
  if (item.last === null) {
    ribbon = `${done > 0 ? `${pageCount(done)} so far` : "No pages yet"} · next page ${whole(next)} · last page not known yet`;
  } else {
    const n = item.last - item.first + 1;
    ribbon = finished
      ? `${whole(n)} / ${whole(n)} pages · finished`
      : `${whole(done)} / ${whole(n)} pages · next page ${whole(next)} · last page ${whole(item.last)}`;
  }
  const current = finished ? undefined : item.parts.find((p) => p.first <= next && p.last >= next);
  const chapter =
    current === undefined
      ? null
      : `${chapterOrdinal(current, item.parts)}, ${pageCount(current.last - item.furthest)} to its end`;
  return {
    title,
    statusText: item.status,
    reading: item.status === "Reading",
    ribbon,
    chapter,
  };
}

// --- The preview ----------------------------------------------------------------

const noThreadReasons = {
  unknown:
    "The last page isn't known yet, so the thread has no end to drag along. Type the page you reached, or press +5, +10 or +20.",
  other: "Enter how many pages it has to get a thread you can drag.",
};

/**
 * The server's answer to the form as it stands: field messages, the live line,
 * the notes, the overlap, the thread's geometry, the quick buttons and what saving
 * would do. Pure: the same form gives the same answer.
 */
export function previewSession(
  items: readonly LogItem[],
  form: LogForm,
  ctx: LogContext,
): SessionPreview {
  const item = findItem(items, form.itemId);
  const isOther = item.kind === "other";
  const pagesIn = readPage(form.otherPages);
  const first = isOther ? 1 : item.first;
  const last = isOther ? (pagesIn !== null && pagesIn > 0 ? pagesIn : null) : item.last;
  const furthest = isOther ? 0 : item.furthest;
  const total = last === null ? null : last - first + 1;
  const done = Math.max(0, furthest - first + 1);
  const next = furthest >= first ? furthest + 1 : first;
  const finished = isFinished(item);
  const parts = isOther ? [] : item.parts;
  const title = isOther ? form.otherTitle.trim() || "Something else" : item.title;
  const fromN = readPage(form.from);
  const toN = readPage(form.to);
  const toEmpty = form.to.trim() === "";

  // The field messages (the picks' "Problems next to fields").
  const errors: FieldErrors = {};
  if (fromN === null) {
    errors.from =
      form.from.trim() === "" ? "Enter the first page you read." : "Enter a page number.";
  } else if (fromN < first) {
    errors.from = `The text starts on page ${whole(first)}.`;
  } else if (last !== null && fromN > last) {
    errors.from =
      finished && !form.reread
        ? "You've read all of it. To log it again, turn on Re-read under More options."
        : `${title} ends on page ${whole(last)}.`;
  }
  if (toEmpty) {
    if (ctx.tried) errors.to = "Enter the page you reached.";
  } else if (toN === null) {
    errors.to = "Enter a page number.";
  } else if (fromN !== null && toN < fromN) {
    errors.to = `Pages to can't be before pages from (${whole(fromN)}).`;
  } else if (last !== null && toN > last) {
    errors.to = `${title} ends on page ${whole(last)}. Enter ${whole(last)} or less.`;
  }
  const date =
    form.dateMode === "today"
      ? ctx.today
      : form.dateMode === "yesterday"
        ? ctx.yesterday
        : form.otherDate;
  if (form.dateMode === "other") {
    if (!isDate(date)) errors.date = "Pick a date.";
    else if (date < ctx.firstDay || date > ctx.today)
      errors.date = `Pick a day from ${formatDate(ctx.firstDay)} to today.`;
  }
  if (isOther) {
    if (form.otherTitle.trim() === "" && ctx.tried) errors.title = "Enter what you read.";
    if (!(pagesIn !== null && pagesIn > 0) && (ctx.tried || form.otherPages.trim() !== ""))
      errors.pages = "Enter how many pages it has.";
  }
  const problemCount = Object.keys(errors).length;
  const complete =
    errors.from === undefined &&
    fromN !== null &&
    toN !== null &&
    toN >= fromN &&
    (last === null || toN <= last);
  const saveAllowed =
    complete &&
    problemCount === 0 &&
    (!isOther || (form.otherTitle.trim() !== "" && pagesIn !== null && pagesIn > 0));

  // Overlap and duplicate: today's earlier sessions of the same item.
  let warning: Warning | null = null;
  let overlapFrom = 0;
  let overlapTo = 0;
  if (complete && !isOther && date === ctx.today) {
    for (const earlier of ctx.sessions) {
      if (earlier.itemId !== item.id) continue;
      const a = Math.max(fromN, earlier.from);
      const b = Math.min(toN, earlier.to);
      if (a > b) continue;
      overlapFrom = a;
      overlapTo = b;
      warning =
        fromN === earlier.from && toN === earlier.to
          ? {
              kind: "duplicate",
              text: `This looks like the session you logged earlier today: ${title}, pages ${span(earlier.from, earlier.to)}.`,
              changeFrom: next,
            }
          : {
              kind: "overlap",
              text: `Today you already logged pages ${span(earlier.from, earlier.to)} of ${title}. Pages ${span(a, b)} would count twice.`,
              changeFrom: next,
            };
    }
  }

  // The live line and the chapter line.
  let liveLine: string | null = null;
  let chapterLine: string | null = null;
  if (complete) {
    const read = toN - fromN + 1;
    const after =
      total !== null && !form.reread && !isOther
        ? ` · ${whole(Math.max(furthest, toN) - first + 1)} / ${whole(total)} after this`
        : "";
    liveLine = `${pageCount(read)} read · pages ${span(fromN, toN)}${after}`;
    if (parts.length > 0) {
      const covered = parts.filter((p) => p.first <= toN && p.last >= fromN);
      const finishedParts = covered.filter((p) => p.last <= toN);
      const holding = parts.find((p) => p.first <= toN && p.last >= toN);
      const tail =
        finishedParts.length > 0
          ? ` · finishes ${finishedParts.map((p) => p.name).join(", ")}`
          : holding !== undefined
            ? ` · ${pageCount(holding.last - toN)} to its end`
            : "";
      chapterLine = covered.map((p) => p.name).join(", ") + tail;
    }
  }
  const hint =
    !toEmpty && !complete
      ? "Fix the pages to see this session."
      : last !== null
        ? "Drag the light along the thread, type the page you reached, or press +5, +10, +20 or To the end."
        : "Type the page you reached, or press +5, +10 or +20.";

  // What saving would do.
  const autoReading =
    !form.reread &&
    !isOther &&
    (item.status === "Upcoming" || item.status === "Bypassed" || item.status === "Dropped");
  const reachesEnd =
    complete && !form.reread && !isOther && last !== null && toN === last && furthest < last;
  const notes: Note[] = [];
  if (form.reread) {
    notes.push({
      kind: "info",
      text: `A re-read keeps progress and status as they are${total !== null ? ` (${whole(done)} / ${whole(total)})` : ""}.`,
    });
  }
  if (autoReading) {
    notes.push({ kind: "info", text: `Saving moves it from ${item.status} to Reading.` });
  }
  if (reachesEnd) {
    notes.push({
      kind: "flag",
      text: "This reaches the last page. After saving, you'll be asked whether to set it Completed.",
    });
  }
  if (isOther) {
    notes.push({
      kind: "info",
      text: "Counts in your daily pages. It moves no volume or story.",
    });
  }
  if (form.estimated) notes.push({ kind: "info", text: "Marked as an estimate." });
  if (ctx.offline) {
    notes.push({
      kind: "offline",
      text: "You're offline. This session waits on this device until you're back.",
    });
  }

  // The quick buttons: from "Pages from" (the next page when it isn't usable).
  const base = fromN !== null && errors.from === undefined ? fromN : next;
  const cap = (v: number): number => (last === null ? v : Math.min(v, last));
  const targets: readonly [string, number | null][] = [
    ["+5", cap(base + 4)],
    ["+10", cap(base + 9)],
    ["+20", cap(base + 19)],
    ["To the end", last],
  ];
  const quick: QuickButton[] = targets.map(([label, to]) => ({
    label,
    to,
    on: complete && to !== null && toN === to,
  }));
  const stepMin =
    fromN !== null && fromN >= first && (last === null || fromN <= last)
      ? fromN
      : last === null
        ? next
        : Math.min(next, last);
  const steps = complete
    ? {
        back: Math.max(stepMin, toN - 1),
        forward: last === null ? toN + 1 : Math.min(last, toN + 1),
      }
    : { back: stepMin, forward: stepMin };
  const endReason =
    last !== null
      ? ""
      : isOther
        ? "To use To the end, enter how many pages it has."
        : "To the end needs the last page. You can add it on the story's page.";

  const thread =
    last === null || total === null
      ? null
      : buildThread({
          first,
          last,
          total,
          furthest,
          next,
          isOther,
          finished,
          parts,
          fromN,
          toN,
          complete,
          reread: form.reread,
          overlap: warning === null ? null : { a: overlapFrom, b: overlapTo },
        });

  return {
    item: itemLines(item, title),
    ofLast: last === null ? "" : `of ${whole(last)}`,
    errors,
    problemCount,
    problemLine:
      problemCount === 0
        ? null
        : problemCount === 1
          ? "Fix the problem above to save."
          : `Fix the ${whole(problemCount)} problems above to save.`,
    complete,
    hint,
    liveLine,
    chapterLine,
    notes,
    warning,
    saveLabel: warning === null ? "Save session" : "Save anyway",
    saveAllowed,
    reachesEnd,
    autoReading,
    thread,
    openEnded:
      thread === null
        ? { text: isOther ? noThreadReasons.other : noThreadReasons.unknown, stretch: complete }
        : null,
    quick,
    steps,
    endReason,
    dateLong: form.dateMode !== "today" && isDate(date) ? formatLongDate(date) : "",
    completion: {
      pagesLine: total === null ? "" : `${whole(total)} / ${whole(total)} pages`,
      text: last === null ? "" : `You reached page ${whole(last)}, the last page of ${title}.`,
    },
    title,
    isOther,
  };
}

interface ThreadInput {
  first: number;
  last: number;
  total: number;
  furthest: number;
  next: number;
  isOther: boolean;
  finished: boolean;
  parts: readonly Part[];
  fromN: number | null;
  toN: number | null;
  complete: boolean;
  reread: boolean;
  overlap: { a: number; b: number } | null;
}

/** Where a page's end sits along the track, and where its start does, in percent. */
function buildThread(i: ThreadInput): Thread {
  const end = (p: number): number => clamp(((p - i.first + 1) / i.total) * 100, 0, 100);
  const start = (p: number): number => clamp(((p - i.first) / i.total) * 100, 0, 100);
  const min =
    i.fromN !== null && i.fromN >= i.first && i.fromN <= i.last
      ? i.fromN
      : Math.min(i.next, i.last);
  const set = i.complete && i.toN !== null;
  const value = set && i.toN !== null ? i.toN : min;
  const stretchStart = set && i.fromN !== null ? start(i.fromN) : 0;
  const stretchEnd = set && i.toN !== null ? end(i.toN) : 0;
  const current = i.finished
    ? undefined
    : i.parts.find((p) => p.first <= i.next && p.last >= i.next);
  const labels: ThreadLabel[] = i.parts
    .filter((p) => ((p.last - p.first + 1) / i.total) * 100 >= 9.5)
    .map((p) => ({
      name: p.name,
      centre: start(p.first) + ((p.last - p.first + 1) / i.total) * 50,
      current: p === current,
    }));
  const holding =
    set && i.toN !== null ? i.parts.find((p) => p.first <= value && p.last >= value) : undefined;
  const snap: Snap[] = i.parts
    .filter((p) => p.last >= min)
    .map((p) => ({
      from: Math.max(min, p.last - 2),
      to: Math.min(i.last, p.last + 2),
      page: p.last,
    }));
  const light = set ? end(value) : start(min);
  return {
    min,
    max: i.last,
    value,
    progress: i.isOther ? 0 : end(i.furthest),
    stretchStart,
    stretchScale: Math.max(0, (stretchEnd - stretchStart) / 100),
    stretchOpacity: i.reread ? 0.45 : 1,
    light,
    lightSet: set,
    overlap:
      i.overlap === null
        ? null
        : { start: start(i.overlap.a), width: end(i.overlap.b) - start(i.overlap.a) },
    ticks: i.parts.slice(0, -1).map((p) => end(p.last)),
    labels,
    sliderStart: end(min),
    sliderWidth: 100 - end(min),
    valueText: set ? `page ${whole(value)}` : `not set yet, starts at page ${whole(min)}`,
    back10: Math.max(min, value - 10),
    forward10: Math.min(i.last, value + 10),
    snap,
    bubbleShift: light < 16 ? -14 : light > 84 ? -86 : -50,
    bubbleChapter: set ? (holding === undefined ? `of ${whole(i.last)}` : holding.name) : "",
    hint:
      "Drag the light to the page you reached." +
      (i.parts.length > 0 ? " It settles on chapter ends." : "") +
      " With the keyboard, the arrows move one page and Shift with an arrow moves ten.",
  };
}

/** The page a drag at `page` lands on: a chapter end within two pages, else where it is. */
export function settle(thread: Thread, page: number): number {
  return thread.snap.find((s) => page >= s.from && page <= s.to)?.page ?? page;
}

/** After Save: ask Set Completed?, or go back with this message. */
export function savedAnswer(
  preview: SessionPreview,
  completed: boolean | null,
  offline: boolean,
): SavedAnswer {
  if (completed === null && preview.reachesEnd) return { ask: true, message: "" };
  if (offline)
    return { ask: false, message: "Saved on this device. It's sent when you're back online." };
  const extra =
    completed === true
      ? ` ${preview.title} is now Completed.`
      : preview.autoReading
        ? ` ${preview.title} is now Reading.`
        : "";
  return { ask: false, message: extra === "" ? "Session logged" : `Session logged.${extra}` };
}
