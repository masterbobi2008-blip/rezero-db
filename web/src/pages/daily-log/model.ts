// The Daily Log's view (phase 27 built the page from Bobi's picks in docs/design/daily-log-picks.md;
// phase 28 gave it the server). Every type here is the contract's: the server sends each word and
// number ready to show, and the page only places them. Only the few shapes the page needs in a
// narrower form are made here (a day or a rest line, the strip's two lines).
import type { Schemas } from "../../api/client";

export type DailyLogView = Schemas["DailyLogView"];
export type StripTile = Schemas["DlStripTile"];
export type StreakTile = Schemas["DlStreakTile"];
export type Strip = Schemas["DlStrip"];
export type LightState = StreakTile["lights"][number];
export type Calendar = Schemas["DlCalendar"];
export type CalendarMonth = Schemas["DlCalendarMonth"];
export type CalendarDay = Schemas["DlCalendarDay"];
export type TableRow = Schemas["DlTableRow"];
export type DayDetail = Schemas["DlDayDetail"];
export type DaySession = Schemas["DlDaySession"];
export type MiniRibbon = Schemas["DlRibbon"];
export type DiarySession = Schemas["DlDiarySession"];
export type DiaryPage = Schemas["DlDiaryPage"];
export type FoldedMonth = Schemas["DlFoldedMonth"];
export type TrashItem = Schemas["DlTrashItem"];

/** A calendar cell's brightness: 0 is a rest day, then 1–9, 10–19, 20–34 and 35 or more pages. */
export type Shade = 0 | 1 | 2 | 3 | 4;

/** The server's shade is a whole number 0 to 4 (the contract says so); anything else shows as none. */
export function shadeOf(n: number): Shade {
  return n === 1 || n === 2 || n === 3 || n === 4 ? n : 0;
}

/** A reading day in the diary: its heading, meta line and sessions. */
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

/** The contract sends one flat entry shape; the page wants a day or a rest line. */
export function entryOf(e: Schemas["DlDiaryEntry"]): DiaryEntry | null {
  if (e.kind === "rest")
    return e.text === undefined ? null : { kind: "rest", key: e.key, text: e.text };
  const shade = shadeOf(e.shade ?? 0);
  if (e.date === undefined || e.heading === undefined || e.meta === undefined || shade === 0)
    return null;
  return {
    kind: "day",
    date: e.date,
    heading: e.heading,
    meta: e.meta,
    shade,
    sessions: e.sessions ?? [],
  };
}

/** A month's diary as far as it is open: its entries and how to ask for the rest, if there is more. */
export interface MonthDiary {
  entries: readonly DiaryEntry[];
  more: { label: string; before: string } | null;
  /** The next page is being asked for (or the last ask failed: `failed`). */
  loading: boolean;
  failed: boolean;
}

/** A session kept on this device and not sent yet (from the outbox, never from the server). */
export interface DeviceRow {
  key: string;
  title: string;
  /** "Pages 121–128", as typed: nothing is worked out on the device. */
  range: string;
  /** "19 Dec 2026" */
  day: string;
  status: "waiting" | "refused";
  /** The server's reason for a refused one. */
  reason?: string;
}
