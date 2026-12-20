// The Daily Log's view (phase 27, Bobi's picks in docs/design/daily-log-picks.md): the shape
// the server will send in phase 28, every word and number ready to show. In phase 27 the
// made-up samples are turned into it by `stand-in.ts` (the recorded exception); phase 28
// replaces these types with the contract's and deletes the stand-in.

/** A heatmap cell's brightness: 0 is a rest day, then 1–9, 10–19, 20–34 and 35 or more pages. */
export type Shade = 0 | 1 | 2 | 3 | 4;

/** One of the streak's lights: a reading day, a rest day, or today before anything is logged. */
export type LightState = "reading" | "rest" | "today-unlogged";

/** One tile of the strip: its label, the big value with its unit word, and two lines. */
export interface StripTile {
  label: string;
  value: string;
  unit: string;
  lines: readonly [string, string];
}

export interface Strip {
  today: StripTile;
  streaks: StripTile & { lights: readonly LightState[]; lightsLabel: string };
  days: StripTile;
  pages: StripTile;
}

export interface CalendarDay {
  /** The contract's plain date, "2026-12-17". */
  date: string;
  shade: Shade;
  /** What a screen reader hears: "17 Dec 2026: 22 pages". */
  label: string;
  today: boolean;
  /** A day still to come (the first month only): drawn, not a button. */
  toCome: boolean;
}

export interface TableRow {
  date: string;
  /** The date as the table writes it: "17 Dec", "19 Dec (today)". */
  dateText: string;
  pages: string;
  amount: string;
}

export interface CalendarMonth {
  /** "2026-12" */
  key: string;
  /** "December" */
  name: string;
  /** Empty cells before the 1st (weeks start on Monday). */
  blanks: number;
  days: readonly CalendarDay[];
  /** The table view: "Pages read each day, December 2026", and one row per counted day. */
  caption: string;
  chip: string;
  rows: readonly TableRow[];
}

export interface Calendar {
  /** Oldest first. */
  months: readonly CalendarMonth[];
  /** The laptop's rows of months (half-years), newest row first; each row oldest to newest. */
  rows: readonly (readonly string[])[];
}

/** A session in a tapped day's popover or sheet. */
export interface DaySession {
  id: string;
  title: string;
  /** "p. 95–106" */
  range: string;
  /** "12" */
  pages: string;
  /** "Volume · Chapter 2–3 · finishes Chapter 2" */
  line: string;
}

export interface DayDetail {
  date: string;
  /** "17 Dec" */
  heading: string;
  /** "Thursday · day 170 · 22 pages" */
  meta: string;
  sessions: readonly DaySession[];
  /** "No sessions on this day." or "Nothing logged yet today."; absent when it has sessions. */
  empty?: string;
}

/**
 * The mini ribbon under a session row, as whole page counts that CSS scales: the item's
 * pages before this session, its pages up to the end of this session, and its text pages.
 */
export interface MiniRibbon {
  done: number;
  to: number;
  total: number;
  reread: boolean;
}

export interface DiarySession {
  id: string;
  version: number;
  title: string;
  /** "Volume", "Side story" or "Something else". */
  kind: string;
  range: string;
  pages: string;
  /** "Chapter 2–3 · finishes Chapter 2", when the item has a chapter map. */
  chapters?: string;
  reread: boolean;
  estimated: boolean;
  note?: string;
  /** Null when the item's last page isn't known: the row shows a fading line instead. */
  ribbon: MiniRibbon | null;
  /** The session popover's lines: "Volume · 17 Dec 2026 · day 170", "p. 95–106 · 12 pages". */
  meta: string;
  pagesLine: string;
}

export interface DiaryDay {
  kind: "day";
  date: string;
  heading: string;
  meta: string;
  shade: Exclude<Shade, 0>;
  sessions: readonly DiarySession[];
}

/** "2 rest days · 13–14 Dec" between two diary days. */
export interface RestLine {
  kind: "rest";
  key: string;
  text: string;
}

export type DiaryEntry = DiaryDay | RestLine;

/** Up to 20 reading days of one month, newest first, and how to ask for the rest. */
export interface DiaryPage {
  entries: readonly DiaryEntry[];
  more: { label: string; cursor: string } | null;
}

/** An earlier month, folded: "November 2026", "21 reading days · 386 pages". */
export interface FoldedMonth {
  key: string;
  name: string;
  line: string;
}

export interface TrashItem {
  id: string;
  title: string;
  /** "p. 1–5 · deleted 18 Dec" */
  line: string;
}

export interface DailyLogView {
  /** Today in Sofia, from the server. */
  today: string;
  subtitle: string;
  /** Day 1: the header's Log reading button gives way to the empty state's. */
  firstDay: boolean;
  strip: Strip;
  calendar: Calendar;
  /** Every counted day's popover, sent with the page so it opens offline too. */
  days: Readonly<Record<string, DayDetail>>;
  diary: {
    /** The current month: its key and name, and its first 20 reading days. */
    current: { key: string; name: string; page: DiaryPage };
    folded: readonly FoldedMonth[];
  };
  trash: { label: string; items: readonly TrashItem[] };
}

/** The view, and the diary's pages: a month's next 20 reading days from a cursor. */
export interface DailyLogSource {
  view: DailyLogView;
  diary: (month: string, cursor: string | null) => DiaryPage;
}

/** A session kept on this device and not sent yet (from the outbox, never from the server). */
export interface DeviceRow {
  key: string;
  title: string;
  /** "p. 121–128 · 8" */
  range: string;
  pages: string;
  /** "19 Dec" */
  day: string;
  status: "waiting" | "refused";
  /** The server's reason for a refused one. */
  reason?: string;
}
