import type { StatsView } from "../../api/calls";
import type { Schemas } from "../../api/client";

// Made-up stand-ins for the server's answers, for tests only (the app never imports them). A
// journey is a list of weeks, each its pages of volumes and of side stories; the first one starts
// on Wednesday 1 Jul 2026, and the last one is not over.

type Pages = Schemas["StatsWeekPages"];
type Score = Schemas["Score"];

const oneDay = 86_400_000;
const firstMonday = Date.UTC(2026, 5, 29);
const iso = (at: number) => new Date(at).toISOString().slice(0, 10);
const shortMonth = (date: Date) =>
  date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
const say = (at: number, year = false) => {
  const date = new Date(at);
  const day = `${String(date.getUTCDate())} ${shortMonth(date)}`;
  return year ? `${day} ${String(date.getUTCFullYear())}` : day;
};
const pagesText = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "page" : "pages"}`;

/** The scales of the made-up charts. */
const weekTop = 160;
const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function weeksOf(list: readonly (readonly [number, number])[]): StatsView["weeks"] {
  const sums = list.map(([volumes, side]) => ({ all: volumes + side, volumes, side }));
  const long = list.length > 26;
  return {
    scale: [50, 100, 150].map((n) => ({ label: String(n), at: String((n * 100) / weekTop) })),
    weeks: sums.map((sum, i) => {
      const monday = firstMonday + i * 7 * oneDay;
      const from = i === 0 ? monday + 2 * oneDay : monday;
      const now = i === list.length - 1;
      const to = monday + (now ? 3 : 6) * oneDay;
      const dates = `${say(from)} – ${say(to, true)}`;
      const tipDates = now ? `${dates}, so far` : dates;
      const pages = (kind: keyof typeof sum): Pages => {
        const n = sum[kind];
        const most = Math.max(...sums.map((s) => s[kind]));
        return {
          pages: String(n),
          height: String((n * 100) / weekTop),
          best: n > 0 && n === most && sums.findIndex((s) => s[kind] === n) === i,
          label: `${tipDates}: ${pagesText(n)}`,
          tip: n === 0 ? "No pages" : pagesText(n),
          line: n === 0 ? "No pages" : `${pagesText(n)}${now ? " so far" : ""}, 1 reading day`,
          daysLabel: `Mon ${pagesText(n)}, Tue rest day`,
        };
      };
      const date = new Date(from);
      const before = new Date(i === 1 ? firstMonday + 2 * oneDay : monday - 7 * oneDay);
      const last = list[i + 25];
      const daysInLast = i + 26 === list.length ? 3 : 6;
      const windowEnd = monday + (25 * 7 + daysInLast) * oneDay;
      return {
        monday: iso(monday),
        dates,
        tipDates,
        shortDates: `${say(from)} – ${say(to)}${now ? ", so far" : ""}`,
        ...((i === 0 || date.getUTCMonth() !== before.getUTCMonth()) && {
          month: shortMonth(date),
          year: String(date.getUTCFullYear()),
          january: date.getUTCMonth() === 0,
        }),
        part: i === 0 || now,
        ...(long &&
          last !== undefined && { window: `${say(from, true)} – ${say(windowEnd, true)}` }),
        all: pages("all"),
        volumes: pages("volumes"),
        side: pages("side"),
        days: names.map((name, day) => {
          const at = monday + day * oneDay;
          const bar = (n: number) => ({
            pages: at === from ? String(n) : "0",
            height: at === from ? "80" : "0",
          });
          return {
            name,
            counted: at >= from && at <= to,
            all: bar(sum.all),
            volumes: bar(sum.volumes),
            side: bar(sum.side),
          };
        }),
        sources: [
          ...(sum.volumes > 0
            ? [{ kind: "volume" as const, name: "Volume 1", pages: pagesText(sum.volumes) }]
            : []),
          ...(sum.side > 0
            ? [{ kind: "side" as const, name: "Side stories", pages: pagesText(sum.side) }]
            : []),
        ],
        logDay: iso(from),
      };
    }),
  };
}

function monthsOf(list: readonly (readonly [string, string, number])[], places: readonly number[]) {
  let total = 0;
  const top = 1000;
  return list.map(([id, name, pages], i) => {
    total += pages;
    const title = new Date(`${id}-15`).toLocaleDateString("en-GB", { month: "long" });
    const soFar = i === list.length - 1 ? " so far" : "";
    const words = `${pagesText(pages)}, ${String(total)} in all`;
    const said = {
      pages: String(pages),
      total: String(total),
      height: String((total * 100) / top),
      words,
      label: `${title}${soFar}: ${words}`,
    };
    return {
      id,
      name,
      title: `${title}${soFar}`,
      tableTitle: `${title} ${id.slice(0, 4)}${soFar === "" ? "" : ", so far"}`,
      shortTitle: `${name} ${id.slice(0, 4)}${soFar === "" ? "" : ", so far"}`,
      year: id.slice(0, 4),
      january: name === "Jan",
      at: String(places[i] ?? 100),
      all: said,
      volumes: said,
      side: said,
    };
  });
}

const book = (number: number, at: number, date: string, total: number) => {
  const words = `finished ${date}, at ${pagesText(total)}`;
  return {
    number,
    name: `Volume ${String(number)}`,
    at: String(at),
    all: String(total / 10),
    volumes: String(total / 10),
    words,
    label: `Volume ${String(number)}, ${words}`,
    link: `Open Volume ${String(number)}`,
  };
};

const ranges = ["0–1.99", "2–3.99", "4–4.99", "5–5.99", "6–7.99", "8–8.99", "9–10"];
const bands = ["red", "orange", "yellow", "green", "teal", "ocean", "sapphire"] as const;
const score = (shown: string, band: number): Score => {
  const range = ranges[band - 1] ?? "";
  return {
    exact: shown,
    shown,
    band: {
      number: band,
      range,
      label: `Score band ${range}`,
      name: bands[band - 1] ?? "red",
    },
  };
};

/** Each group's stories: how many, and the score of the first. */
function scoresOf(counts: readonly number[]): StatsView["scores"] {
  const most = Math.max(...counts, 1);
  const total = counts.reduce((sum, n) => sum + n, 0);
  return {
    ...(total > 0 && { scored: `${String(total)} scored`, average: "5.85" }),
    unscored: "1 story without a score",
    unscoredCount: "1",
    groups: counts.map((count, i) => {
      const band = 7 - i;
      const range = ranges[band - 1] ?? "";
      const heading = range.replace("–", " to ");
      const words = `${String(count)} ${count === 1 ? "story" : "stories"}`;
      return {
        key: range.replace("–", "-"),
        range,
        heading,
        band,
        count,
        share: String((count * 100) / most),
        label: `${heading}: ${words}`,
        words,
        stories: Array.from({ length: Math.min(count, 8) }, (_, n) => ({
          id: `story-${String(band)}-${String(n)}`,
          title: `The ${["Paper", "Copper", "Hollow", "Painted"][n % 4] ?? ""} Ferry ${String(band)}.${String(n + 1)}`,
          score: score(
            range.split("–")[0] === "9" ? "9.13" : `${range.split("–")[0] ?? ""}.50`,
            band,
          ),
        })),
        link: count > 8 ? `All ${String(count)} in Rankings` : "Open in Rankings",
      };
    }),
  };
}

const more: NonNullable<StatsView["more"]> = {
  facts: [
    { value: "11", label: "stories still to read", to: "toRead" },
    { value: "609", label: "side-story pages still to read", to: "toRead" },
    { value: "844", label: "side-story pages read, 58\u00a0%", to: "stories" },
    { value: "10.8", label: "days per volume, on average", to: "volumes" },
    { value: "5.35", label: "average score of completed stories", to: "completedRanked" },
    { value: "6.91", label: "average score of stories still to read", to: "toReadRanked" },
  ],
  statuses: [
    { status: "completed", count: "14" },
    { status: "upcoming", count: "9" },
    { status: "reading", count: "2" },
    { status: "bypassed", count: "2" },
    { status: "dropped", count: "0" },
  ],
  best: [
    { id: "bells", title: "The Night the Bells Rang", status: "upcoming" },
    { id: "lantern", title: "The Lantern Keeper's Long Night", status: "reading" },
    { id: "harbour", title: "Harbour in Winter", status: "upcoming" },
  ].map((s) => ({
    ...s,
    status: s.status as "upcoming" | "reading",
    score: score("9.13", 7),
    cover: { shown: false },
    coverKind: "coming" as const,
  })),
  bestLink: "All 11 in Rankings",
};

/** Seven weeks: two volumes finished, 26 stories scored. */
export const sampleStats: StatsView = {
  started: true,
  title: "614 pages read in 47 days",
  pages: "614",
  words: ["pages read", "in 47 days"],
  line: "13.1 pages a day, 19.3 per reading day",
  best: "145 best week",
  soFar: "614 so far",
  figures: [
    { value: "47", label: "days so far" },
    { value: "32", label: "reading days, 15 rest days" },
    { value: "614", label: "pages" },
    { value: "19.3", label: "pages per reading day" },
  ],
  weeks: weeksOf([
    [88, 0],
    [110, 16],
    [0, 0],
    [86, 0],
    [115, 30],
    [40, 51],
    [0, 78],
  ]),
  total: {
    scale: [{ label: "500", at: "50" }],
    all: "0,100 25,80 50,60 78,38.6",
    volumes: "0,100 50,70 78,56",
    side: "0,100 50,95 78,82",
    months: monthsOf(
      [
        ["2026-07", "Jul", 360],
        ["2026-08", "Aug", 254],
      ],
      [51.6, 78.3],
    ),
    books: [book(1, 20, "12 Jul 2026", 198), book(2, 63, "7 Aug 2026", 412)],
  },
  scores: scoresOf([4, 3, 9, 4, 0, 3, 3]),
  more,
};

/** Forty weeks: the strip, a window of 26, thin books. */
export const longStats: StatsView = {
  ...sampleStats,
  title: "3,900 pages read in 278 days",
  pages: "3,900",
  words: ["pages read", "in 278 days"],
  weeks: weeksOf(
    Array.from({ length: 40 }, (_, i) => [((i * 37) % 90) + 10, i % 3 === 0 ? 0 : (i * 23) % 50]),
  ),
  total: {
    ...sampleStats.total,
    months: monthsOf(
      [
        ["2026-07", "Jul", 90],
        ["2026-08", "Aug", 90],
        ["2026-09", "Sep", 90],
        ["2026-10", "Oct", 90],
        ["2026-11", "Nov", 90],
        ["2026-12", "Dec", 90],
        ["2027-01", "Jan", 90],
        ["2027-02", "Feb", 90],
        ["2027-03", "Mar", 90],
        ["2027-04", "Apr", 90],
      ],
      [11, 22, 33, 44, 55, 66, 77, 87, 98, 100],
    ),
    books: Array.from({ length: 24 }, (_, i) =>
      book(i + 1, 4 + i * 1.6, "7 Aug 2026", 200 + i * 20),
    ),
  },
};

/** Stories, but none with a score. */
export const unscoredStats: StatsView = {
  ...sampleStats,
  scores: scoresOf([0, 0, 0, 0, 0, 0, 0]),
  more: { ...more, facts: more.facts.slice(0, 4), best: [], bestLink: undefined },
};

/** Day 1, nothing logged. */
export const firstStats: StatsView = {
  started: false,
  title: "0 pages so far, on day 1",
  pages: "0",
  words: ["pages so far,", "on day 1"],
  line: "The journey starts today, 1 Jul 2026",
  figures: [
    { value: "1", label: "day so far" },
    { value: "0", label: "reading days, 1 rest day" },
    { value: "0", label: "pages" },
    { value: "–", label: "pages per reading day" },
  ],
  weeks: weeksOf([[0, 0]]),
  total: {
    scale: [{ label: "50", at: "50" }],
    all: "0,100 1.67,100",
    volumes: "0,100 1.67,100",
    side: "0,100 1.67,100",
    months: monthsOf([["2026-07", "Jul", 0]], [1.67]),
    books: [],
  },
  scores: scoresOf([0, 0, 0, 0, 0, 0, 0]),
};
