import type { JourneyView, Schemas } from "../../api/client";

type Arc = Schemas["JourneyArc"];
type Day = Schemas["JourneyDay"];

// Made-up stand-ins for the server's answers, for tests only (the app never imports them). A line
// is written as letters, a day each: V a volume, S side stories, B both, "." not read, o today not
// logged yet, / a day inside a cut break; a capital F after a day lights it.

const kinds: Record<string, Day["kind"]> = {
  V: "volume",
  S: "side",
  B: "both",
  ".": "none",
  o: "today",
  "/": "cut",
};

/** The scale of the made-up pictures: 60 days to a line, as for any young journey. */
const scale = 60;
const percent = (days: number): string => String((days * 100) / scale);

function daysOf(line: string, first: number): Day[] {
  const days: Day[] = [];
  let at = 0;
  for (const letter of line) {
    const last = days.at(-1);
    if (letter === "F") {
      if (last !== undefined) last.finished = true;
      continue;
    }
    const kind = kinds[letter] ?? "none";
    const day = first + days.length;
    const read = kind === "volume" || kind === "side" || kind === "both";
    days.push({ day, at: percent(at), kind, shade: read ? (day % 4) + 1 : 0, finished: false });
    if (kind !== "today") at += kind === "cut" ? 0 : 1;
  }
  return days;
}

export function arcOf(
  number: number,
  first: number,
  line: string,
  blocks: Schemas["JourneyBlock"][],
  more: Partial<Arc> = {},
): Arc {
  const days = daysOf(line, first);
  const length = `${String(days.length)} days`;
  const drawn = days.filter((d) => d.kind !== "today").at(-1);
  return {
    id: `arc-${String(number)}`,
    name: `Arc ${String(number)}`,
    label: `Arc ${String(number)}, ${length}`,
    current: false,
    end: drawn === undefined ? "0" : percent(Number(drawn.at) * 0.6 + 1),
    words: length,
    days,
    breaks: [],
    blocks,
    panel: {
      title: `Arc ${String(number)}`,
      dates: "1 Jul – 6 Jul 2026",
      line: `${length}, 120 pages`,
      pieces: [
        { kind: "volume", days: 3, words: "3 with a volume" },
        { kind: "side", days: 1, words: "1 with side stories" },
        { kind: "none", days: 2, words: "2 not read" },
      ],
    },
    ...more,
  };
}

export const volumeAt = (
  number: number,
  day: number,
  at: number,
  width: number,
): Schemas["JourneyBlock"] => ({
  id: `volume-${String(number)}`,
  kind: "volume",
  number,
  label: `Volume ${String(number)}, ${String(width)} reading days`,
  day,
  at: percent(at),
  width: percent(width),
  reading: false,
});

export const sideAt = (
  number: number,
  day: number,
  at: number,
  width: number,
): Schemas["JourneyBlock"] => ({
  ...volumeAt(number, day, at, width),
  id: `after-${String(number)}`,
  kind: "side",
  label: `Side stories after Volume ${String(number)}, ${String(width)} reading days`,
  booklet: percent(at),
});

const row = (
  id: string,
  name: string,
  dates: string,
  days: number,
  read: number,
  total = false,
): Schemas["JourneyRow"] => ({
  id,
  name,
  dates,
  days: String(days),
  read: String(read),
  notRead: String(days - read),
  pages: String(read * 20),
  perDay: "20.0",
  total,
});

const next = { number: 4, name: "Volume 4", words: "is next" };

/** Day 21: two arcs, side stories after each volume, and Volume 4 is next. */
export const sampleJourney: JourneyView = {
  day: "21",
  title: "Day 21 of your journey",
  line: "21 Jul 2026, started on 1 Jul 2026",
  shortLine: "since 1 Jul 2026",
  started: true,
  low: false,
  waiting: false,
  dayWidth: percent(1),
  next,
  arcs: [
    arcOf(1, 1, "VF.VVFS.", [volumeAt(1, 1, 0, 3), sideAt(1, 5, 4, 1)]),
    arcOf(
      2,
      7,
      "VVF..VFBS.VVVFS..S",
      [volumeAt(2, 7, 0, 5), sideAt(2, 12, 6, 2), volumeAt(3, 16, 8, 3), sideAt(3, 19, 11, 2)],
      {
        current: true,
        words: undefined,
        label: "Arc 2, 15 days so far",
        panel: {
          title: "Arc 2",
          dates: "7 Jul – 21 Jul 2026, so far",
          line: "15 days, 200 pages",
          pieces: [
            { kind: "volume", days: 6, words: "6 with a volume" },
            { kind: "side", days: 3, words: "3 with side stories" },
            { kind: "both", days: 1, words: "1 with both" },
            { kind: "none", days: 5, words: "5 not read" },
          ],
        },
      },
    ),
  ],
  rows: [
    row("volume-1", "Volume 1", "1 Jul – 4 Jul", 4, 3),
    row("after-1", "Side stories", "5 Jul", 1, 1),
    row("arc-1", "Arc 1", "1 Jul – 6 Jul", 6, 4, true),
    row("volume-2", "Volume 2", "7 Jul – 12 Jul", 6, 4),
    row("after-2", "Side stories", "12 Jul – 13 Jul", 2, 2),
    row("volume-3", "Volume 3", "15 Jul – 17 Jul", 3, 3),
    row("after-3", "Side stories", "since 18 Jul", 4, 2),
    row("arc-2", "Arc 2", "since 7 Jul", 15, 10, true),
  ],
};

/** Day 30, nothing logged today: he is in a break that is cut short. */
export const breakJourney: JourneyView = {
  ...sampleJourney,
  day: "30",
  title: "Day 30 of your journey",
  waiting: true,
  arcs: sampleJourney.arcs.map((arc) =>
    arc.current
      ? {
          ...arc,
          end: percent(22),
          breaks: [
            {
              day: 22,
              at: percent(15),
              width: percent(7),
              words: "9 days",
              short: "9",
              now: true,
            },
          ],
        }
      : arc,
  ),
};

/** Volume 4 is being read, on the first two days of a new arc: no next book, a length instead. */
export const readingJourney: JourneyView = {
  ...sampleJourney,
  next: undefined,
  arcs: [
    ...sampleJourney.arcs.map((arc) => ({ ...arc, current: false, words: "15 days" })),
    arcOf(3, 22, "VV", [{ ...volumeAt(4, 22, 0, 2), reading: true }], {
      current: true,
      label: "Arc 3, 2 days so far",
      words: "2 days so far",
    }),
  ],
};

/** The first day, before anything was read. */
export const firstDay: JourneyView = {
  ...sampleJourney,
  day: "1",
  title: "Day 1 of your journey",
  line: "It starts today, 1 Jul 2026",
  shortLine: "It starts today, 1 Jul 2026",
  started: false,
  waiting: true,
  next: { number: 1, name: "Volume 1", words: "is next" },
  arcs: [arcOf(1, 1, "o", [], { current: true, label: "Arc 1, 1 day so far", words: undefined })],
  rows: [],
};

/** Seven arcs: every line is lower. */
export const longJourney: JourneyView = {
  ...sampleJourney,
  day: "600",
  title: "Day 600 of your journey",
  low: true,
  next: undefined,
  arcs: [1, 2, 3, 4, 5, 6, 7].map((n) =>
    arcOf(n, n * 60 - 59, "VVF.VVFSS..S".repeat(4), [volumeAt(n, n * 60 - 59, 0, 5)], {
      current: n === 7,
    }),
  ),
};
