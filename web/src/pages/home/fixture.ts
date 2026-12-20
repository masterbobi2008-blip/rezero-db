import type { HomeView } from "../../api/client";

// A made-up Home answer for tests only (never imported by the app): Friday 18 Dec 2026, day 171,
// six volumes finished, a side story being read with its chapter line, Volume 7 up next. Every
// line is written the way the server writes it; the page only shows them.

type Item = NonNullable<HomeView["current"]>;

const progress = (over: Partial<Item["progress"]>): Item["progress"] => ({
  started: true,
  pagesRead: 40,
  pagesDone: 40,
  textPages: 180,
  pagesLeft: 140,
  nextPage: 41,
  furthestPage: 40,
  lastPageLogged: false,
  daysTaken: 3,
  ...over,
});

export const sampleStory: Item = {
  work: "story-1",
  kind: "story",
  title: "A Quiet Errand (made up)",
  placement: 6,
  arc: { number: 3, label: "Arc 3" },
  status: "reading",
  progress: progress({}),
  chapterLine: "Chapter 3 of 6 · 12 pages to its end",
  cover: { shown: true },
  kindLine: "Side story, after Volume 6",
  pagesLine: "40 of 180 pages",
  lengthLine: "Side story · 180 pages",
};

export const sampleNext: Item = {
  work: "volume-7",
  kind: "volume",
  title: "Volume 7",
  volume: 7,
  arc: { number: 3, label: "Arc 3" },
  progress: progress({ started: false, pagesRead: 0, pagesDone: 0, textPages: 260, nextPage: 9 }),
  cover: { shown: false, placeholder: "Vol. 7" },
  kindLine: "Main volume",
  pagesLine: "0 of 260 pages",
  lengthLine: "Main volume · 260 pages",
};

const day = (
  date: string,
  short: string,
  name: string,
  pages: number,
  over: Partial<HomeView["week"]["days"][number]> = {},
): HomeView["week"]["days"][number] => ({
  date,
  pages,
  today: false,
  future: false,
  short,
  count: pages > 0 ? String(pages) : "–",
  label: `${name}: ${pages > 0 ? `${String(pages)} pages` : "no pages"}`,
  ...over,
});

export function homeView(over: Partial<HomeView> = {}): HomeView {
  return {
    today: "2026-12-18",
    journeyDay: 171,
    greeting: "afternoon",
    readingPosition: 6,
    current: sampleStory,
    upNext: sampleNext,
    queueFinishes: "2027-01-20",
    shelf: {
      volumes: [1, 2, 3, 4, 5, 6].map((number) => ({ number, textPages: 200, days: 9 })),
      completedStories: 9,
      nextVolume: 7,
      recent: [2, 3, 4, 5, 6].map((number) => ({
        number,
        label: `Volume ${String(number)}, finished in 9 days`,
      })),
      line: "6 volumes finished · 9 side stories completed",
    },
    week: {
      pagesToday: 6,
      line: "6 pages today",
      days: [
        day("2026-12-14", "Mon", "Monday", 18),
        day("2026-12-15", "Tue", "Tuesday", 0),
        day("2026-12-16", "Wed", "Wednesday", 25),
        day("2026-12-17", "Thu", "Thursday", 0),
        day("2026-12-18", "Fri", "Friday, today", 6, { today: true }),
        day("2026-12-19", "Sat", "Saturday", 0, {
          future: true,
          count: "",
          label: "Saturday: not yet",
        }),
        day("2026-12-20", "Sun", "Sunday", 0, {
          future: true,
          count: "",
          label: "Sunday: not yet",
        }),
      ],
    },
    ...over,
  };
}
