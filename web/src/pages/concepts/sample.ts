// The design concepts (phases 14 to 16): made-up sample data in the shape of
// the contract's HomeView, shared by every concept so they show the same
// journey, and so the design picked after phase 16 can be wired to the real
// view later (phase 29). Every name, title and number here is invented: no
// content from the story, and no volume above 6 (web/CLAUDE.md).
import type { HomeView } from "../../api/client";

export type SampleKey = "mid" | "well" | "fresh" | "quiet" | "volume";

export const sampleKeys: readonly SampleKey[] = ["mid", "well", "fresh", "quiet", "volume"];

/** What the switch at the bottom of the page says for each sample. */
export const sampleLabels: Record<SampleKey, string> = {
  mid: "Mid-journey",
  well: "Well along",
  fresh: "Fresh start",
  quiet: "Quiet spell",
  volume: "In a volume",
};

/** An address's `?sample=` value: anything unknown means the first sample. */
export function sampleFrom(value: unknown): SampleKey {
  return sampleKeys.find((key) => key === value) ?? "mid";
}

/** The address's search part: the first sample leaves the address clean. */
export interface SampleSearch {
  sample: Exclude<SampleKey, "mid"> | undefined;
}

export function searchFor(key: SampleKey): SampleSearch {
  return { sample: key === "mid" ? undefined : key };
}

/** A route's `validateSearch`: whatever is in the address becomes a known sample. */
export function validateSampleSearch(search: Record<string, unknown>): SampleSearch {
  return searchFor(sampleFrom(search.sample));
}

const noProgress = {
  started: false,
  pagesRead: 0,
  pagesDone: 0,
  textPages: 0,
  pagesLeft: 0,
  nextPage: 1,
  furthestPage: 0,
  lastPageLogged: false,
  daysTaken: 0,
};

const shelf = {
  volumes: [
    { number: 1, textPages: 212, days: 4 },
    { number: 2, textPages: 248, days: 12 },
    { number: 3, textPages: 231, days: 10 },
    { number: 4, textPages: 219, days: 9 },
  ],
  completedStories: 12,
  nextVolume: 5,
};

// A side story in the middle: 40 of 180 pages, with the next main volume
// waiting behind it.
const lanternRoad = {
  work: "invented-1",
  kind: "story",
  title: "The Lantern Road",
  status: "reading",
  placement: 4,
  progress: {
    started: true,
    pagesRead: 40,
    pagesDone: 40,
    textPages: 180,
    pagesLeft: 140,
    nextPage: 41,
    furthestPage: 40,
    lastPageLogged: false,
    daysTaken: 3,
  },
  chapterLine: "Chapter 3 of 6 · 12 pages to its end",
  aboutDays: 6,
  cover: { shown: false, placeholder: "Side story" },
} as const satisfies HomeView["current"];

const volumeFive = {
  work: "invented-5",
  kind: "volume",
  title: "Volume 5",
  volume: 5,
  progress: { ...noProgress, textPages: 224 },
  cover: { shown: false, placeholder: "Vol. 5" },
} as const satisfies HomeView["upNext"];

/** Saturday 12 Dec 2026 is day 165 (1 Jul 2026 is day 1). */
const week = (pages: readonly number[]) =>
  [
    "2026-12-07",
    "2026-12-08",
    "2026-12-09",
    "2026-12-10",
    "2026-12-11",
    "2026-12-12",
    "2026-12-13",
  ].map((date, i) => ({
    date,
    pages: pages[i] ?? 0,
    today: date === "2026-12-12",
    future: date === "2026-12-13",
  }));

export const samples: Record<SampleKey, HomeView> = {
  // Three reading days this week; four volumes done.
  mid: {
    today: "2026-12-12",
    journeyDay: 165,
    greeting: "afternoon",
    readingPosition: 4,
    current: lanternRoad,
    upNext: volumeFive,
    queueFinishes: "2026-12-21",
    shelf,
    week: {
      days: week([18, 0, 31, 0, 0, 9]),
      pagesToday: 9,
      lastReadingDate: "2026-12-12",
      daysSinceLastReading: 0,
    },
  },

  // Five volumes done, a side story in its last chapters, the sixth volume
  // next: a fuller sky. A good week, five reading days.
  well: {
    today: "2026-12-12",
    journeyDay: 165,
    greeting: "evening",
    readingPosition: 5,
    current: {
      work: "invented-2",
      kind: "story",
      title: "The Glass Orchard",
      status: "reading",
      placement: 5,
      progress: {
        started: true,
        pagesRead: 126,
        pagesDone: 126,
        textPages: 136,
        pagesLeft: 10,
        nextPage: 127,
        furthestPage: 126,
        lastPageLogged: false,
        daysTaken: 5,
      },
      chapterLine: "Chapter 5 of 5 · 10 pages to its end",
      aboutDays: 1,
      cover: { shown: false, placeholder: "Side story" },
    },
    upNext: {
      work: "invented-6",
      kind: "volume",
      title: "Volume 6",
      volume: 6,
      progress: { ...noProgress, textPages: 240 },
      aboutDays: 8,
      cover: { shown: false, placeholder: "Vol. 6" },
    },
    queueFinishes: "2026-12-22",
    shelf: {
      volumes: [...shelf.volumes, { number: 5, textPages: 224, days: 11 }],
      completedStories: 17,
      nextVolume: 6,
    },
    week: {
      days: week([22, 14, 0, 26, 30, 12]),
      pagesToday: 12,
      lastReadingDate: "2026-12-12",
      daysSinceLastReading: 0,
    },
  },

  // Day 1: nothing read, nothing on the shelf, the first volume ahead.
  fresh: {
    today: "2026-07-01",
    journeyDay: 1,
    greeting: "morning",
    readingPosition: 0,
    upNext: {
      work: "invented-1v",
      kind: "volume",
      title: "Volume 1",
      volume: 1,
      progress: { ...noProgress, textPages: 212 },
      aboutDays: 5,
      cover: { shown: false, placeholder: "Vol. 1" },
    },
    queueFinishes: "2026-12-30",
    shelf: { volumes: [], completedStories: 0, nextVolume: 1 },
    week: {
      days: [
        "2026-06-29",
        "2026-06-30",
        "2026-07-01",
        "2026-07-02",
        "2026-07-03",
        "2026-07-04",
        "2026-07-05",
      ].map((date) => ({
        date,
        pages: 0,
        today: date === "2026-07-01",
        future: date > "2026-07-01",
      })),
      pagesToday: 0,
    },
  },

  // Nine days without a page: the shelf is the same, the week is empty.
  quiet: {
    today: "2026-12-12",
    journeyDay: 165,
    greeting: "late",
    readingPosition: 4,
    current: {
      ...lanternRoad,
      progress: {
        ...lanternRoad.progress,
        pagesDone: 12,
        pagesRead: 12,
        pagesLeft: 168,
        nextPage: 13,
        furthestPage: 12,
        daysTaken: 1,
      },
      chapterLine: "Chapter 1 of 6 · 21 pages to its end",
      aboutDays: 9,
    },
    upNext: volumeFive,
    queueFinishes: "2026-12-28",
    shelf,
    week: {
      days: week([]),
      pagesToday: 0,
      lastReadingDate: "2026-12-03",
      daysSinceLastReading: 9,
    },
  },

  // Four volumes done and Volume 5 itself in hand, a good way in: the one
  // sample where the shelf's current volume is a real volume (concept 3's
  // ember-outlined spine).
  volume: {
    today: "2026-12-12",
    journeyDay: 165,
    greeting: "evening",
    readingPosition: 4,
    current: {
      work: "invented-5",
      kind: "volume",
      title: "Volume 5",
      volume: 5,
      progress: {
        started: true,
        pagesRead: 96,
        pagesDone: 96,
        textPages: 224,
        pagesLeft: 128,
        nextPage: 97,
        furthestPage: 96,
        lastPageLogged: false,
        daysTaken: 4,
      },
      chapterLine: "Chapter 2 of 5 · 31 pages to its end",
      aboutDays: 7,
      cover: { shown: false, placeholder: "Vol. 5" },
    },
    upNext: {
      work: "invented-6",
      kind: "volume",
      title: "Volume 6",
      volume: 6,
      progress: { ...noProgress, textPages: 240 },
      aboutDays: 9,
      cover: { shown: false, placeholder: "Vol. 6" },
    },
    queueFinishes: "2026-12-25",
    shelf,
    week: {
      days: week([20, 25, 0, 17, 0, 14]),
      pagesToday: 14,
      lastReadingDate: "2026-12-12",
      daysSinceLastReading: 0,
    },
  },
};
