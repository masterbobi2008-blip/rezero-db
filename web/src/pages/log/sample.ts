// Log reading (phase 24): the made-up samples the page shows until phase 25 reads
// the real log. Every title and number here is invented: nothing from the story,
// and no volume above 6 (web/CLAUDE.md). "Today" is day 170, Thursday, 17 Dec 2026.
import type { LogContext, LogForm, LogItem, LoggedSession } from "./model";

export const sampleToday = "2026-12-17";
export const sampleYesterday = "2026-12-16";
export const sampleFirstDay = "2026-07-01";

export const sampleItems: readonly LogItem[] = [
  {
    id: "v5",
    kind: "volume",
    title: "Volume 5",
    group: "reading",
    status: "Reading",
    first: 11,
    last: 258,
    furthest: 120,
    parts: [
      { name: "Prologue", first: 11, last: 19 },
      { name: "Chapter 1", first: 20, last: 54 },
      { name: "Chapter 2", first: 55, last: 97 },
      { name: "Chapter 3", first: 98, last: 141 },
      { name: "Chapter 4", first: 142, last: 180 },
      { name: "Chapter 5", first: 181, last: 219 },
      { name: "Chapter 6", first: 220, last: 249 },
      { name: "Epilogue", first: 250, last: 258 },
    ],
  },
  {
    id: "ashes",
    kind: "story",
    title: "Ashes on the Northern Road",
    group: "reading",
    status: "Reading",
    first: 1,
    last: 156,
    furthest: 142,
    parts: [],
  },
  {
    id: "orchard",
    kind: "story",
    title: "The Glass Orchard",
    group: "reading",
    status: "Reading",
    first: 1,
    last: null,
    furthest: 0,
    parts: [],
  },
  {
    id: "v6",
    kind: "volume",
    title: "Volume 6",
    group: "unfinished",
    status: "Not started",
    first: 9,
    last: 240,
    furthest: 0,
    parts: [],
  },
  {
    id: "lantern",
    kind: "story",
    title: "The Lantern Keeper's Wager",
    group: "unfinished",
    status: "Upcoming",
    first: 1,
    last: 64,
    furthest: 0,
    parts: [],
  },
  {
    id: "v4",
    kind: "volume",
    title: "Volume 4",
    group: "finished",
    status: "Completed",
    first: 13,
    last: 262,
    furthest: 262,
    parts: [],
  },
  {
    id: "mill",
    kind: "story",
    title: "A Quiet Week at the Mill",
    group: "finished",
    status: "Completed",
    first: 1,
    last: 30,
    furthest: 30,
    parts: [],
  },
  {
    id: "v3",
    kind: "volume",
    title: "Volume 3",
    group: "finished",
    status: "Completed",
    first: 11,
    last: 244,
    furthest: 244,
    parts: [],
  },
  {
    id: "v2",
    kind: "volume",
    title: "Volume 2",
    group: "finished",
    status: "Completed",
    first: 13,
    last: 280,
    furthest: 280,
    parts: [],
  },
  {
    id: "v1",
    kind: "volume",
    title: "Volume 1",
    group: "finished",
    status: "Completed",
    first: 9,
    last: 236,
    furthest: 236,
    parts: [],
  },
  {
    id: "other",
    kind: "other",
    title: "Something else",
    group: "other",
    status: "Not started",
    first: 1,
    last: null,
    furthest: 0,
    parts: [],
  },
];

/** Already logged today: the overlap and duplicate warning reads this. */
export const sampleSessions: readonly LoggedSession[] = [
  { itemId: "v5", date: sampleToday, from: 110, to: 120 },
];

// --- The states the preview switch shows (the picks' "States" table) ----------

export const stateKeys = [
  "opening",
  "first",
  "reread",
  "overlap",
  "last",
  "unknown",
  "other",
  "problems",
  "offline",
] as const;

export type StateKey = (typeof stateKeys)[number];

export const stateLabels: Record<StateKey, string> = {
  opening: "Opening",
  first: "First session",
  reread: "Re-read",
  overlap: "Overlap",
  last: "Last page",
  unknown: "Unknown last page",
  other: "Something else",
  problems: "Problems on fields",
  offline: "Pending offline",
};

/** An address's `?state=` value: anything unknown means the opening state. */
export function stateFrom(value: unknown): StateKey {
  return stateKeys.find((key) => key === value) ?? "opening";
}

const opening: LogForm = {
  itemId: "v5",
  from: "121",
  to: "",
  dateMode: "today",
  otherDate: "2026-12-15",
  reread: false,
  estimated: false,
  notes: "",
  otherTitle: "",
  otherPages: "",
};

/** What each state starts with: the form and whether the device is offline. */
export function stateStart(key: StateKey): { form: LogForm; offline: boolean; more: boolean } {
  const form = (change: Partial<LogForm>): LogForm => ({ ...opening, ...change });
  switch (key) {
    case "first":
      return {
        form: form({ itemId: "lantern", from: "1", to: "12" }),
        offline: false,
        more: false,
      };
    case "reread":
      return {
        form: form({ itemId: "mill", from: "1", to: "30", reread: true }),
        offline: false,
        more: true,
      };
    case "overlap":
      return { form: form({ from: "115", to: "130" }), offline: false, more: false };
    case "last":
      return {
        form: form({ itemId: "ashes", from: "143", to: "156" }),
        offline: false,
        more: false,
      };
    case "unknown":
      return {
        form: form({ itemId: "orchard", from: "1", to: "18" }),
        offline: false,
        more: false,
      };
    case "other":
      return {
        form: form({
          itemId: "other",
          from: "1",
          to: "12",
          otherTitle: "Short essay collection",
          otherPages: "40",
        }),
        offline: false,
        more: false,
      };
    case "problems":
      return { form: form({ from: "121", to: "115" }), offline: false, more: false };
    case "offline":
      return { form: form({ to: "130" }), offline: true, more: false };
    case "opening":
      return { form: form({}), offline: false, more: false };
  }
}

/** The context every sample answer is made in. */
export function sampleContext(offline: boolean, tried: boolean): LogContext {
  return {
    today: sampleToday,
    yesterday: sampleYesterday,
    firstDay: sampleFirstDay,
    sessions: sampleSessions,
    offline,
    tried,
  };
}
