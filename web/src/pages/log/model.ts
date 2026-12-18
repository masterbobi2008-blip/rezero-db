// Log reading (phase 24): the shapes of what the page shows. Phase 25 puts the
// answers in the contract and the API sends them (the picks' "What the server
// sends ready-made"); until then `stand-in.ts` makes them from the made-up
// samples. The page itself never works anything out: it shows these and sends
// the person's typing back.

export type ItemKind = "volume" | "story" | "other";

/** The words a status is shown with (03 "Status"). */
export type ItemStatus =
  "Reading" | "Upcoming" | "Not started" | "Completed" | "Bypassed" | "Dropped";

/** The item list's fixed order (spec 04): being read, then not finished, then finished, then typed. */
export type ItemGroup = "reading" | "unfinished" | "finished" | "other";

/** One part of a chapter map: its name and its first and last page. */
export interface Part {
  name: string;
  first: number;
  last: number;
}

/** A volume or a story as the log knows it. `last` is null while the last page isn't known. */
export interface LogItem {
  id: string;
  kind: ItemKind;
  title: string;
  group: ItemGroup;
  status: ItemStatus;
  first: number;
  last: number | null;
  furthest: number;
  parts: readonly Part[];
}

/** A session already logged (the overlap and duplicate check reads these). */
export interface LoggedSession {
  itemId: string;
  date: string;
  from: number;
  to: number;
}

export type DateMode = "today" | "yesterday" | "other";

/** What the person has typed or chosen so far. Pages stay text until the API reads them. */
export interface LogForm {
  itemId: string;
  from: string;
  to: string;
  dateMode: DateMode;
  otherDate: string;
  reread: boolean;
  estimated: boolean;
  notes: string;
  /** "Something else": the title and the page count it was typed with. */
  otherTitle: string;
  otherPages: string;
}

/** What the answer depends on besides the form. */
export interface LogContext {
  today: string;
  yesterday: string;
  /** Day 1 of the journey: no session before it. */
  firstDay: string;
  sessions: readonly LoggedSession[];
  offline: boolean;
  /** Save was pressed once: the empty fields now say so. */
  tried: boolean;
}

/** What the page says about the item at the top (and in the list). */
export interface ItemLines {
  title: string;
  statusText: string;
  /** The ember dot and ring: the item is being read. */
  reading: boolean;
  ribbon: string | null;
  chapter: string | null;
}

export interface ListEntry {
  id: string;
  title: string;
  meta: string;
  reading: boolean;
}

export interface ListGroup {
  name: string;
  entries: readonly ListEntry[];
}

export interface Note {
  kind: "info" | "flag" | "offline";
  text: string;
}

export interface Warning {
  kind: "overlap" | "duplicate";
  text: string;
  /** What "Change pages" sets "Pages from" to: the next page. */
  changeFrom: number;
}

export interface FieldErrors {
  from?: string;
  to?: string;
  date?: string;
  title?: string;
  pages?: string;
}

export interface QuickButton {
  label: string;
  /** The page it sets "Pages to" to; null when it can't (no last page). */
  to: number | null;
  on: boolean;
}

/** A drag that ends from `from` to `to` lands on `page` (the chapter end it settles on). */
export interface Snap {
  from: number;
  to: number;
  page: number;
}

export interface ThreadLabel {
  name: string;
  /** Where its centre sits along the track, in percent. */
  centre: number;
  current: boolean;
}

/** The thread's geometry, in percent of the track, and where each key lands. */
export interface Thread {
  min: number;
  max: number;
  value: number;
  /** Read up to here: the unread part is covered from this point. */
  progress: number;
  /** This session's stretch: where it starts, how much of the track it fills (0 to 1) and how strongly. */
  stretchStart: number;
  stretchScale: number;
  stretchOpacity: number;
  /** The light: where it sits, and whether "Pages to" is set (an unset light is pale). */
  light: number;
  lightSet: boolean;
  overlap: { start: number; width: number } | null;
  ticks: readonly number[];
  labels: readonly ThreadLabel[];
  /** The slider's hit area: from where "Pages from" ends, to the end of the track. */
  sliderStart: number;
  sliderWidth: number;
  valueText: string;
  /** What Shift with an arrow (ten pages) settles on: always inside the range. */
  back10: number;
  forward10: number;
  snap: readonly Snap[];
  /** The phone's bubble: its chapter, and how far it shifts (percent of its own width) to stay on screen. */
  bubbleChapter: string;
  bubbleShift: number;
  hint: string;
}

/** The server's answer to the form as it stands. */
export interface SessionPreview {
  item: ItemLines;
  /** "of 258", or empty when the last page isn't known. */
  ofLast: string;
  errors: FieldErrors;
  problemCount: number;
  problemLine: string | null;
  /** Both pages are good: the live line, the thread and the notes show. */
  complete: boolean;
  /** The line shown before the session is complete. */
  hint: string;
  liveLine: string | null;
  chapterLine: string | null;
  notes: readonly Note[];
  warning: Warning | null;
  saveLabel: string;
  saveAllowed: boolean;
  /** The session logs the last page (a re-read and "Something else" never do). */
  reachesEnd: boolean;
  /** Saving moves the item to Reading. */
  autoReading: boolean;
  thread: Thread | null;
  /** No thread: why, in words. */
  openEnded: { text: string; stretch: boolean } | null;
  quick: readonly QuickButton[];
  /** What −1 and +1 (the phone's buttons) settle "Pages to" on: always inside the range. */
  steps: { back: number; forward: number };
  /** Why To the end is off, or empty. */
  endReason: string;
  /** The date in full when it isn't today, else empty. */
  dateLong: string;
  /** What Set Completed? says. */
  completion: { pagesLine: string; text: string };
  title: string;
  isOther: boolean;
}

/** What the page does after Save: ask Set Completed?, or go back with this message. */
export interface SavedAnswer {
  ask: boolean;
  message: string;
}
