import type { Schemas } from "../../api/client";

type RankedStory = Schemas["RankedStory"];
type RankingsView = Schemas["RankingsView"];

// A made-up stand-in for the server's answer, for tests only (the app never imports it): 26
// scored stories in 3 arcs and one with no score, nothing above Volume 6. Every title and camp is
// invented, and every number is written out.

type Row = readonly [
  rank: number,
  title: string,
  arc: number,
  after: number | undefined,
  camp: "harbour" | "lantern" | undefined,
  shown: string,
  band: number,
  status: RankedStory["status"],
  uncapped?: string,
];

const bands: readonly (readonly [Schemas["ScoreBand"]["name"], string])[] = [
  ["red", "0–1.99"],
  ["orange", "2–3.99"],
  ["yellow", "4–4.99"],
  ["green", "5–5.99"],
  ["teal", "6–7.99"],
  ["ocean", "8–8.99"],
  ["sapphire", "9–10"],
];
const camps = { harbour: "Camp Harbour", lantern: "Camp Lantern" } as const;

const rows: readonly Row[] = [
  [1, "The Night the Bells Rang", 3, 6, "harbour", "10.00", 7, "upcoming", "10.59"],
  [2, "The Lantern Keeper's Long Night", 3, 6, "harbour", "10.00", 7, "reading", "10.43"],
  [3, "Harbour in Winter", 3, undefined, undefined, "10.00", 7, "upcoming", "10.12"],
  [4, "The Cartographer Meets Cats", 3, 5, "harbour", "9.13", 7, "completed"],
  [5, "A Map Without Names", 2, undefined, undefined, "8.70", 6, "upcoming"],
  [6, "The Salt Merchant's Road", 3, 5, "harbour", "8.39", 6, "completed"],
  [6, "The Weaver's Promise", 2, 4, "lantern", "8.39", 6, "upcoming"],
  [8, "The Harbour Master's Promise", 3, 5, "harbour", "7.99", 5, "completed"],
  [9, "Cassia Counts the Stars", 1, 1, "lantern", "7.21", 5, "completed"],
  [10, "The Tabby's Sunny Tricks", 3, 6, "lantern", "6.99", 5, "completed"],
  [
    11,
    "A Long Morning at the Mill That Takes Two Lines to Read",
    1,
    1,
    "lantern",
    "6.80",
    5,
    "completed",
  ],
  [12, "The Quiet Festival", 2, 3, "lantern", "6.11", 5, "upcoming"],
  [13, "A Quiet Night Before the Voyage", 3, 6, "lantern", "6.06", 5, "upcoming"],
  [14, "The Tinker's Busy Week", 1, 1, "harbour", "5.78", 4, "upcoming"],
  [15, "Ashes on the Northern Road", 3, 6, "harbour", "5.71", 4, "reading"],
  [16, "The Glass Orchard", 3, 6, "harbour", "5.44", 4, "completed"],
  [17, "The Lamplighter's Errand", 1, 1, "lantern", "5.08", 4, "completed"],
  [18, "A Lost Letter in the Archive", 2, 3, "harbour", "4.69", 3, "completed"],
  [19, "Fenwick's Day Off", 2, 4, undefined, "4.44", 3, "upcoming"],
  [20, "Tea Leaves for Beginners", 2, 2, "lantern", "3.93", 2, "completed"],
  [21, "The Lamp-Lit Study Circle", 2, 2, "lantern", "3.54", 2, "completed"],
  [22, "Elowen's Winter Lessons", 2, 2, "lantern", "2.76", 2, "completed"],
  [23, "A Ferry Too Early", 1, 1, "lantern", "1.71", 1, "completed"],
  [24, "The Clerk's Splendid Year", 2, 2, "lantern", "1.25", 1, "completed"],
  [25, "The Boathouse Party: Evening Edition", 2, 2, "lantern", "1.24", 1, "bypassed"],
  [26, "Notes From the Lighthouse", 2, undefined, undefined, "0.79", 1, "upcoming"],
];

const line = (parts: (string | undefined)[]) => {
  const kept = parts.filter((p) => p !== undefined);
  return kept.length === 0 ? undefined : kept.join(" · ");
};

function story(row: Row): RankedStory {
  const [rank, title, arc, after, camp, shown, band, status, uncapped] = row;
  const [name, range] = bands[band - 1] ?? ["red", ""];
  const rest = [
    after === undefined ? undefined : `after Volume ${String(after)}`,
    camp === undefined ? undefined : camps[camp],
  ];
  return {
    id: title.toLowerCase().replace(/[^a-z]+/g, "-"),
    title,
    status,
    arc,
    campId: camp,
    detail: line([`Arc ${String(arc)}`, ...rest]),
    detailInArc: line(rest),
    rank,
    score: {
      score: {
        exact: shown,
        shown,
        band: {
          number: band,
          name,
          range,
          label: `Score band ${range}`,
        },
      },
      uncapped: { exact: uncapped ?? shown, shown: uncapped ?? shown },
      showUncapped: uncapped !== undefined,
    },
    cover: { shown: false },
    coverKind: rank === 5 ? "hidden" : "coming",
  };
}

export const sampleRankings: RankingsView = {
  rubric: { code: "v3", name: "Made-up rubric", status: "current" },
  subtitle: "26 stories scored with v3",
  stories: rows.map(story),
  unscored: [
    { id: "an-alternate-ending", title: "An Alternate Ending", arc: 1, status: "bypassed" },
  ],
  groups: [
    { band: 7, heading: "9 to 10" },
    { band: 6, heading: "8 to 8.99" },
    { band: 5, heading: "6 to 7.99" },
    { band: 4, heading: "5 to 5.99" },
    { band: 3, heading: "4 to 4.99" },
    { band: 2, heading: "2 to 3.99" },
    { band: 1, heading: "0 to 1.99" },
  ],
  arcs: [
    { number: 1, label: "Arc 1" },
    { number: 2, label: "Arc 2" },
    { number: 3, label: "Arc 3" },
  ],
  camps: [
    { id: "harbour", name: "Camp Harbour" },
    { id: "lantern", name: "Camp Lantern" },
  ],
};

/** The first day: stories, but none with a score. */
export const noScores: RankingsView = {
  ...sampleRankings,
  subtitle: undefined,
  stories: [],
};
