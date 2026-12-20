// The Daily Log's made-up samples (phase 27): invented titles only, nothing from a volume
// above 6. They hold what was read each day from 1 Jul to 19 Dec 2026; `stand-in.ts` turns
// them into the view the server will send in phase 28. The numbers are chosen so the page
// shows exactly what Bobi's picks show (docs/design/daily-log-picks.md): 118 reading days
// out of 172, 2,214 pages, the best day 65 pages on 10 Aug, a longest streak of 21 days,
// November with 21 reading days and 386 pages, and December as the prototype draws it.

export type Kind = "volume" | "story" | "other";

export interface SampleChapter {
  name: string;
  first: number;
  last: number;
}

export interface SampleItem {
  title: string;
  kind: Kind;
  /** The first text page. */
  first: number;
  /** The last page, or null while it isn't known. */
  last: number | null;
  chapters?: readonly SampleChapter[];
}

export interface SampleSession {
  id: string;
  date: string;
  item: string;
  from: number;
  to: number;
  reread?: boolean;
  estimated?: boolean;
  note?: string;
}

/** A volume's chapter map: a prologue, then six chapters of even length. */
function volumeMap(first: number, last: number): SampleChapter[] {
  const prologueEnd = first + 13;
  const chapters: SampleChapter[] = [{ name: "Prologue", first, last: prologueEnd }];
  const each = (last - prologueEnd - ((last - prologueEnd) % 6)) / 6;
  for (let i = 0; i < 6; i++) {
    const start = prologueEnd + 1 + i * each;
    chapters.push({
      name: `Chapter ${String(i + 1)}`,
      first: start,
      last: i === 5 ? last : start + each - 1,
    });
  }
  return chapters;
}

export const items: Readonly<Record<string, SampleItem>> = {
  "volume-1": {
    title: "Volume 1",
    kind: "volume",
    first: 9,
    last: 320,
    chapters: volumeMap(9, 320),
  },
  "volume-2": {
    title: "Volume 2",
    kind: "volume",
    first: 9,
    last: 340,
    chapters: volumeMap(9, 340),
  },
  "volume-3": {
    title: "Volume 3",
    kind: "volume",
    first: 9,
    last: 330,
    chapters: volumeMap(9, 330),
  },
  "volume-4": {
    title: "Volume 4",
    kind: "volume",
    first: 9,
    last: 350,
    chapters: volumeMap(9, 350),
  },
  "volume-5": {
    title: "Volume 5",
    kind: "volume",
    first: 11,
    last: 258,
    chapters: [
      { name: "Prologue", first: 11, last: 24 },
      { name: "Chapter 1", first: 25, last: 60 },
      { name: "Chapter 2", first: 61, last: 100 },
      { name: "Chapter 3", first: 101, last: 141 },
      { name: "Chapter 4", first: 142, last: 180 },
      { name: "Chapter 5", first: 181, last: 220 },
      { name: "Chapter 6", first: 221, last: 258 },
    ],
  },
  "volume-6": {
    title: "Volume 6",
    kind: "volume",
    first: 9,
    last: 300,
    chapters: volumeMap(9, 300),
  },
  "lantern-road": { title: "The Lantern Road", kind: "story", first: 1, last: 48 },
  "marigold-station": { title: "Marigold Station", kind: "story", first: 1, last: 64 },
  "quiet-week": { title: "A Quiet Week at the Mill", kind: "story", first: 1, last: 30 },
  "weather-windmills": { title: "Weather for Windmills", kind: "story", first: 1, last: 52 },
  "salt-moons": { title: "Salt and Paper Moons", kind: "story", first: 1, last: 88 },
  "mill-lantern": { title: "The Mill Lantern", kind: "story", first: 1, last: 40 },
  "field-guide": { title: "A field guide to ferns", kind: "other", first: 1, last: 60 },
  "quiet-almanac": { title: "A Quiet Almanac", kind: "story", first: 1, last: 169 },
  "glass-orchard": { title: "The Glass Orchard", kind: "story", first: 1, last: null },
  ashes: { title: "Ashes on the Northern Road", kind: "story", first: 1, last: 156 },
  "lantern-keeper": { title: "The Lantern Keeper’s Wager", kind: "story", first: 1, last: 120 },
  essays: { title: "Short essay collection", kind: "other", first: 1, last: 40 },
};

/** Pages read each day of July to November 2026 (0 is a rest day). */
const julyToNovember: readonly (readonly number[])[] = [
  [
    21, 16, 12, 25, 12, 24, 0, 8, 0, 12, 0, 5, 8, 19, 0, 0, 0, 0, 13, 24, 0, 0, 30, 0, 41, 15, 20,
    11, 15, 29, 0,
  ],
  [
    31, 2, 2, 40, 10, 11, 16, 16, 14, 65, 29, 39, 10, 20, 9, 15, 5, 11, 21, 39, 21, 0, 16, 0, 17, 0,
    0, 10, 11, 0, 0,
  ],
  [
    16, 0, 18, 16, 17, 21, 6, 0, 0, 9, 14, 0, 43, 20, 0, 12, 13, 18, 0, 0, 20, 41, 0, 10, 20, 0, 6,
    23, 0, 27,
  ],
  [
    38, 5, 25, 0, 15, 0, 2, 25, 0, 0, 0, 27, 12, 3, 18, 0, 0, 6, 0, 36, 33, 3, 21, 0, 21, 14, 37, 0,
    0, 0, 32,
  ],
  [
    28, 2, 14, 12, 6, 23, 33, 2, 21, 11, 2, 7, 0, 18, 0, 22, 0, 0, 0, 11, 0, 0, 22, 40, 0, 23, 0,
    26, 34, 29,
  ],
];

/** What was read from July to November, in order: each piece runs from its first page to its last. */
const queue: readonly { item: string; from: number; to: number }[] = [
  { item: "volume-1", from: 9, to: 320 },
  { item: "lantern-road", from: 1, to: 48 },
  { item: "volume-2", from: 9, to: 340 },
  { item: "marigold-station", from: 1, to: 64 },
  { item: "volume-3", from: 9, to: 330 },
  { item: "quiet-week", from: 1, to: 30 },
  { item: "weather-windmills", from: 1, to: 52 },
  { item: "volume-4", from: 9, to: 350 },
  { item: "salt-moons", from: 1, to: 88 },
  { item: "mill-lantern", from: 1, to: 40 },
  { item: "field-guide", from: 1, to: 60 },
  { item: "quiet-almanac", from: 1, to: 169 },
  { item: "glass-orchard", from: 1, to: 12 },
  { item: "ashes", from: 1, to: 98 },
];

/** A few notes and estimates, by session id, so the rows show every kind of mark. */
const marks: Readonly<Record<string, Partial<SampleSession>>> = {
  "s-2026-08-10-1": { note: "A long rainy afternoon." },
  "s-2026-09-13-1": { estimated: true },
  "s-2026-10-20-1": { note: "Finished on the bus home." },
  "s-2026-11-24-1": { estimated: true },
};

function pad(n: number): string {
  return n < 10 ? `0${String(n)}` : String(n);
}

/** Walks the days and the queue together: each day's pages go to the piece being read. */
function laterSessions(
  months: readonly (readonly number[])[],
  startYear: number,
  startMonth: number,
  pieces: readonly { item: string; from: number; to: number }[],
): SampleSession[] {
  const out: SampleSession[] = [];
  let piece = 0;
  let page = pieces[0]?.from ?? 1;
  months.forEach((days, m) => {
    const month = startMonth + m;
    const year = startYear + (month > 12 ? 1 : 0);
    const monthNo = month > 12 ? month - 12 : month;
    days.forEach((pages, d) => {
      let left = pages;
      let n = 0;
      const date = `${String(year)}-${pad(monthNo)}-${pad(d + 1)}`;
      while (left > 0) {
        const current = pieces[piece];
        if (current === undefined) throw new Error("the sample's queue ran out");
        const take = Math.min(left, current.to - page + 1);
        n += 1;
        const id = `s-${date}-${String(n)}`;
        out.push({ id, date, item: current.item, from: page, to: page + take - 1, ...marks[id] });
        left -= take;
        page += take;
        if (page > current.to) {
          piece += 1;
          page = pieces[piece]?.from ?? 1;
        }
      }
    });
  });
  return out;
}

/** December as the prototype draws it (the ids are the prototype's). */
const december: readonly SampleSession[] = [
  { id: "d1", date: "2026-12-01", item: "ashes", from: 99, to: 114 },
  { id: "d3", date: "2026-12-03", item: "volume-5", from: 11, to: 24 },
  { id: "d4", date: "2026-12-04", item: "volume-5", from: 25, to: 37 },
  { id: "d6", date: "2026-12-06", item: "lantern-keeper", from: 1, to: 15 },
  { id: "d7", date: "2026-12-07", item: "volume-5", from: 38, to: 50 },
  { id: "d9", date: "2026-12-09", item: "volume-5", from: 51, to: 85 },
  { id: "d10", date: "2026-12-10", item: "glass-orchard", from: 13, to: 18 },
  { id: "d11", date: "2026-12-11", item: "ashes", from: 115, to: 132, note: "Read on the train." },
  { id: "d12", date: "2026-12-12", item: "essays", from: 1, to: 40, estimated: true },
  { id: "d15", date: "2026-12-15", item: "quiet-week", from: 1, to: 30, reread: true },
  { id: "d16", date: "2026-12-16", item: "volume-5", from: 86, to: 94 },
  { id: "d17a", date: "2026-12-17", item: "volume-5", from: 95, to: 106 },
  { id: "d17b", date: "2026-12-17", item: "ashes", from: 133, to: 142 },
  { id: "d18", date: "2026-12-18", item: "volume-5", from: 107, to: 120 },
];

/** Every session from 1 Jul to 18 Dec 2026, in log order. */
export const sessions: readonly SampleSession[] = [
  ...laterSessions(julyToNovember, 2026, 7, queue),
  ...december,
];

/** State 2: today's session. */
export const todaysSession: SampleSession = {
  id: "d19",
  date: "2026-12-19",
  item: "volume-5",
  from: 121,
  to: 128,
};

/** The session state 5 deletes: 17 Dec's second one, so that day becomes 12 pages. */
export const deletedInSample = "d17b";

/** "After January": what came after 19 Dec, to 19 Jan 2027 (today is 20 Jan, not logged yet). */
const afterDecember: readonly (readonly number[])[] = [
  [8, 0, 14, 22, 0, 18, 9, 0, 0, 25, 31, 12, 0],
  [16, 20, 0, 11, 27, 0, 0, 19, 24, 13, 0, 30, 15, 0, 22, 10, 0, 17, 21],
];

export const winterSessions: readonly SampleSession[] = laterSessions(
  [[...Array<number>(18).fill(0), ...(afterDecember[0] ?? [])], afterDecember[1] ?? []],
  2026,
  12,
  [
    { item: "volume-5", from: 121, to: 258 },
    { item: "volume-6", from: 9, to: 300 },
  ],
);

/** The Trash: two sessions deleted on 18 Dec, each with the day it was logged for. */
export const trashed: readonly { session: SampleSession; deletedOn: string }[] = [
  {
    session: { id: "t1", date: "2026-12-05", item: "lantern-keeper", from: 1, to: 5 },
    deletedOn: "2026-12-18",
  },
  {
    session: { id: "t2", date: "2026-12-18", item: "volume-5", from: 107, to: 110 },
    deletedOn: "2026-12-18",
  },
];

/** State 3: what waits on this device (the outbox's own rows, never the server's). */
export const deviceRows = [
  {
    key: "o1",
    title: "Volume 5",
    range: "p. 121–128",
    pages: "8",
    day: "19 Dec",
    status: "waiting",
  },
  {
    key: "o2",
    title: "Ashes on the Northern Road",
    range: "p. 143–160",
    pages: "18",
    day: "18 Dec",
    status: "refused",
    reason: "Pages to can’t be past the last page (156).",
  },
] as const;

/** The kept copy's time in state 4, "As of 19 Dec 2026, 14:05" in Sofia. */
export const keptAt = "2026-12-19T12:05:00Z";

/** The error ID in state 9. */
export const sampleErrorId = "E-7K2QXM";

export const stateKeys = [
  "normal",
  "logged",
  "device",
  "offline",
  "deleted",
  "trash",
  "loading",
  "first-day",
  "failed",
  "older-month",
  "after-january",
] as const;

export type StateKey = (typeof stateKeys)[number];

export const stateLabels: Readonly<Record<StateKey, string>> = {
  normal: "1. Normal",
  logged: "2. Today logged",
  device: "3. Waiting and couldn’t send",
  offline: "4. Offline",
  deleted: "5. Just deleted",
  trash: "6. Trash open",
  loading: "7. Loading",
  "first-day": "8. Day 1, empty",
  failed: "9. Failed to load",
  "older-month": "10. An older month opened",
  "after-january": "11. After January",
};

export function stateFrom(value: unknown): StateKey {
  return stateKeys.find((k) => k === value) ?? "normal";
}
