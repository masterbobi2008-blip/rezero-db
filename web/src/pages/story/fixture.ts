import type { Schemas } from "../../api/client";
import type { ComponentRow, Part, Rating, Reading, Score, SessionEntry, Story } from "./model";

// Made-up stories in the shapes the server sends (`StoryView.page`), for the tests only: the app
// never imports this file. Every name, title and number is invented.

const bands: Record<number, [Score["band"]["name"], string]> = {
  1: ["red", "0–1.99"],
  5: ["teal", "5–5.99"],
  4: ["green", "4–4.99"],
  7: ["sapphire", "9–10"],
};

function score(shown: string, band: number): Score {
  const [name, range] = bands[band] ?? ["sapphire", "9–10"];
  return {
    exact: shown,
    shown,
    band: { number: band, name, range, label: `Score band ${range}` },
  };
}

/** A component from 0 to 5: its range covers 37.5 % to 100 % of the −3 to +5 scale. */
const part = (code: string, value: string, length: number): ComponentRow => ({
  code,
  name: code,
  range: "0 to 5",
  value,
  rangeSpan: { start: "37.5", length: "62.5" },
  bar: { start: "37.5", length: String(length), below: false },
});

const craft = (value: string, bar: NonNullable<ComponentRow["bar"]>): ComponentRow => ({
  code: "Craft",
  name: "Craft",
  range: "−3 to +1",
  value,
  rangeSpan: { start: "0", length: "50" },
  bar,
});

const version = "v3 · Sidecontent Rating Index v3";
const unknownDate = "Rated on an unknown date (before dates were kept)";

const session = (
  id: string,
  date: string,
  day: string,
  range: string,
  count: string,
  chapters?: string,
  tags: string[] = [],
): SessionEntry => ({ kind: "session", id, date, day, range, count, chapters, tags });

const gap = (id: string, words: string): SessionEntry => ({ kind: "gap", id, words, tags: [] });

const fact = ([label, value]: [string, string]) => ({ label, value });

const chapterParts: Part[] = [
  {
    name: "Prologue",
    title: "A Light on the Water",
    pages: "1–3",
    finished: "finished 14 Dec 2026",
    state: "finished",
    needsStart: false,
  },
  {
    name: "Chapter 1",
    title: "The Keeper Counts the Oil",
    pages: "4–52",
    state: "current",
    needsStart: false,
  },
  {
    name: "Chapter 2",
    title: "Fog Over the Quay",
    pages: "53–101",
    state: "open",
    needsStart: false,
  },
  { name: "Chapter 3", pages: "102–150", state: "open", needsStart: false },
  { name: "Chapter 4", pages: "151–197", state: "open", needsStart: false },
];

const lanternRating: Rating = {
  version,
  parts: [part("Character", "5.00", 62.5), part("World", "4.80", 60), part("Reach", "4.20", 52.5)],
  craft: craft("0.73", { start: "37.5", length: "9.125", below: false }),
  yield: "9.70",
  uncapped: "10.43",
  total: { score: score("10.00", 7), worthIt: "Worth it: Yes", capped: "Capped at 10.00" },
  ratedOn: unknownDate,
};

const lanternReading: Reading = {
  pages: "10 / 197 pages",
  queue: "In the queue · #4",
  ribbon: [
    { pages: 3, fill: "1", name: "Prologue", short: "", current: false },
    { pages: 49, fill: "0.1428", name: "Chapter 1", short: "1", current: true },
    { pages: 49, fill: "0", name: "Chapter 2", short: "2", current: false },
    { pages: 49, fill: "0", name: "Chapter 3", short: "3", current: false },
    { pages: 47, fill: "0", name: "Chapter 4", short: "4", current: false },
  ],
  ribbonLine: "42 pages to the end of Chapter 1",
  numbers: (
    [
      ["Read day", "167 · 14 Dec 2026"],
      ["Days taken", "3"],
      ["Days not read", "0"],
      ["Pages read", "10"],
      ["Pages / day", "3.3"],
      ["Read after", "Volume 6"],
    ] as [string, string][]
  ).map(fact),
  tracksChapters: true,
  sessions: [
    session("s3", "16 Dec 2026", "Day 169", "Pages 6–10", "5 pages", "Chapter 1"),
    session("s2", "15 Dec 2026", "Day 168", "Pages 4–5", "2 pages", "Chapter 1"),
    session("s1", "14 Dec 2026", "Day 167", "Pages 1–3", "3 pages", "Prologue · finished Prologue"),
  ],
  sessionCount: "3",
  firstShown: 3,
};

const translator = {
  open: "https://drive.google.com/file/d/made-up-file/view",
  translation: "Machine translation",
  notes: [
    {
      name: "Prologue",
      title: "A Light on the Water",
      notes: ["A made-up note about the word for lamp oil."],
      credits: [],
    },
    {
      name: "Chapter 1",
      notes: ["Another made-up note."],
      credits: ["Translated by a made-up person"],
    },
  ],
};

export const lantern: Story = {
  id: "sample-lantern",
  version: 1,
  title: "The Lantern Keeper’s Long Night",
  status: "reading",
  detail: "Side story · Arc 3 · after Volume 6 · Camp Harbour",
  score: score("10.00", 7),
  uncapped: "10.43 uncapped",
  toConfirm: true,
  reading: lanternReading,
  chapters: {
    canEdit: true,
    editPages: true,
    state: "complete",
    lead: {
      name: "Chapter 1",
      title: "The Keeper Counts the Oil",
      place: "1 of 4 · pages 4–52",
      done: "7 of 49 pages",
      left: "42 pages to its end",
      fill: "0.1428",
    },
    parts: chapterParts,
  },
  rating: lanternRating,
  others: [
    {
      code: "v2",
      tag: "Archived",
      shift: "Shift =",
      shiftSaid: "Shift: no change",
      score: score("10.0", 7),
      values: "Psychology 4.5 · Lore 4.5 · Delivery 1.0",
    },
  ],
  ratingNote: "Craft held back by the slow middle.",
  focusNote: "Alder, Gideon | a night in the lighthouse",
  cover: { kind: "coming", shared: "It is the cover of Lanternbook 1, used by 1 story." },
  facts: (
    [
      ["Arc", "Arc 3"],
      ["Period", "Prequel"],
      ["Placement", "After Volume 6"],
      ["Source", "Special volume"],
      ["Book", "Lanternbook 1"],
      ["Pages", "197"],
      ["Camp", "Camp Harbour"],
    ] as [string, string][]
  ).map(fact),
  main: [
    { id: "alder", name: "Alder", seen: "Vol. 1" },
    { id: "gideon", name: "Gideon", seen: "Vol. 5" },
    { id: "fenwick", name: "Fenwick", seen: "Side stories" },
  ],
  supporting: [
    { id: "cassia", name: "Cassia", seen: "Vol. 1" },
    { id: "elowen", name: "Elowen", seen: "Vol. 2" },
    { id: "brannoch", name: "Brannoch", seen: "—" },
  ],
  places: [
    { id: "harbour-town", name: "Harbour Town" },
    { id: "lighthouse", name: "The Old Lighthouse" },
    { id: "mill", name: "Tidewater Mill" },
  ],
  notes: [
    "The night watch is the best part: almost nothing happens, and the lamp does the talking.",
    "Reread the letter scene before starting the next one.",
  ],
  files: [
    {
      id: "f1",
      name: "lantern-keeper-scan.pdf",
      size: "2.4 MB",
      added: "Added 6 Dec 2026",
      kind: "file",
    },
  ],
  blockers: [
    { kind: "sessions", words: "See the sessions" },
    { kind: "queue", words: "Open the queue" },
    { kind: "files", words: "See the file" },
  ],
  blockedWords:
    "You can’t delete this story. It has 3 logged sessions, a place in the queue and 1 attached file.",
};

export const errand: Story = {
  id: "sample-errand",
  version: 1,
  title: "The Lamplighter’s Errand",
  status: "completed",
  detail: "Side story · Arc 1 · after Volume 1 · Camp Lantern",
  score: score("5.08", 5),
  toConfirm: true,
  reading: {
    pages: "10 / 10 pages",
    queue: "In the queue · #2",
    ribbon: [{ pages: 10, fill: "1", current: false }],
    numbers: (
      [
        ["Read day", "5 · 5 Jul 2026"],
        ["Days taken", "1"],
        ["Days not read", "0"],
        ["Pages read", "10"],
        ["Pages / day", "10.0"],
        ["Read after", "Volume 1"],
      ] as [string, string][]
    ).map(fact),
    tracksChapters: false,
    sessions: [
      session("e1", "5 Jul 2026", "Day 5", "Pages 1–10", "10 pages", undefined, ["estimated"]),
    ],
    sessionCount: "1",
    firstShown: 1,
  },
  rating: {
    version,
    parts: [part("Character", "2.40", 30), part("World", "1.20", 15), part("Reach", "2.70", 33.75)],
    craft: craft("0.20", { start: "37.5", length: "2.5", below: false }),
    yield: "4.88",
    total: { score: score("5.08", 5), worthIt: "Worth it: Yes" },
    ratedOn: "Rated on 3 Dec 2026",
  },
  others: [
    {
      code: "v2",
      tag: "Archived",
      shift: "Shift ▲ 0.48",
      shiftSaid: "Shift up 0.48",
      score: score("4.6", 4),
      values: "Psychology 2.6 · Lore 1.5 · Delivery 0.5",
    },
    {
      // A Draft's Shift is Draft minus Current (03, "Shift"): 5.40 − 5.075.
      code: "v4",
      tag: "Draft",
      shift: "Shift ▲ 0.33",
      shiftSaid: "Shift up 0.33",
      score: score("5.40", 5),
      values: "Character 2.50 · World 1.40 · Reach 2.80 · Craft 0.20",
    },
  ],
  cover: { kind: "hidden" },
  facts: (
    [
      ["Arc", "Arc 1"],
      ["Placement", "After Volume 1"],
      ["Source", "Collection"],
      ["Book", "Harbour Lights Vol. 1"],
      ["Pages", "10"],
      ["Camp", "Camp Lantern"],
    ] as [string, string][]
  ).map(fact),
  main: [{ id: "alder", name: "Alder", seen: "Vol. 1" }],
  supporting: [],
  places: [{ id: "harbour-town", name: "Harbour Town" }],
  notes: [],
  files: [],
  blockers: [
    { kind: "sessions", words: "See the sessions" },
    { kind: "queue", words: "Open the queue" },
  ],
  blockedWords: "You can’t delete this story. It has 1 logged session and a place in the queue.",
};

/** Nothing read, nothing rated: the empty parts step aside (pick 20B). */
export const ending: Story = {
  id: "sample-ending",
  version: 1,
  title: "An Alternate Ending",
  status: "bypassed",
  detail: "Side story",
  toConfirm: true,
  reading: {
    ribbon: [],
    numbers: [],
    tracksChapters: false,
    sessions: [],
    sessionCount: "0",
    firstShown: 0,
  },
  others: [],
  cover: { kind: "none" },
  facts: [{ label: "Source", value: "Web novel" }],
  main: [
    { id: "alder", name: "Alder", seen: "Vol. 1" },
    { id: "cassia", name: "Cassia", seen: "Vol. 1" },
  ],
  supporting: [],
  places: [],
  notes: [],
  files: [],
  blockers: [],
};

export const lighthouse: Story = {
  id: "sample-lighthouse",
  version: 1,
  title: "Notes From the Lighthouse",
  status: "upcoming",
  detail: "Side story · Arc 2",
  score: score("0.79", 1),
  toConfirm: false,
  reading: {
    ribbon: [],
    numbers: [],
    tracksChapters: false,
    sessions: [],
    sessionCount: "0",
    firstShown: 0,
  },
  rating: {
    version,
    parts: [
      part("Character", "1.80", 22.5),
      part("World", "0.60", 7.5),
      part("Reach", "1.00", 12.5),
    ],
    craft: craft("−2.11", { start: "11.125", length: "26.375", below: true }),
    yield: "2.90",
    total: { score: score("0.79", 1), worthIt: "Worth it: No" },
    ratedOn: "Rated on 3 Dec 2026",
  },
  others: [
    {
      code: "v2",
      tag: "Archived",
      shift: "Shift ▼ 0.91",
      shiftSaid: "Shift down 0.91",
      score: score("1.7", 1),
      values: "Psychology 1.9 · Lore 0.8 · Delivery −1.0",
    },
  ],
  cover: { kind: "hidden" },
  facts: (
    [
      ["Arc", "Arc 2"],
      ["Source", "Event special"],
      ["Pages", "3"],
    ] as [string, string][]
  ).map(fact),
  main: [],
  supporting: [],
  places: [{ id: "lighthouse", name: "The Old Lighthouse" }],
  notes: [],
  files: [],
  blockers: [],
};

// --- The variants the states box shows ----------------------------------------------------

export const longTitle: Story = {
  ...lantern,
  title:
    "A Long Morning at the Mill That Takes Two Lines to Read, and on a Small Phone Rather More Than Two",
};

/** Thirty sessions, with gaps between some of them. */
function manySessions(): Story {
  const entries: SessionEntry[] = [];
  for (let i = 30; i >= 1; i--) {
    entries.push(
      session(
        `m${String(i)}`,
        `${String(i)} Nov 2026`,
        `Day ${String(123 + i)}`,
        `Pages ${String(i * 3 - 2)}–${String(i * 3)}`,
        "3 pages",
        "Chapter 2",
        i % 7 === 0 ? ["re-read"] : [],
      ),
    );
    if (i % 4 === 1 && i > 1) {
      entries.push(gap(`g${String(i)}`, "2 days not read"));
    }
  }
  return {
    ...lantern,
    reading: { ...lanternReading, sessions: entries, sessionCount: "30", firstShown: 6 },
    blockedWords:
      "You can’t delete this story. It has 30 logged sessions, a place in the queue and 1 attached file.",
  };
}
export const thirtySessions = manySessions();

const titles: Record<string, string> = {
  "Chapter 3": "A Letter Unsent",
  "Chapter 4": "Morning, at Last",
};
export const allTitles: Story = {
  ...lantern,
  chapters: {
    ...(lantern.chapters as NonNullable<Story["chapters"]>),
    parts: chapterParts.map((p) => ({ ...p, title: p.title ?? titles[p.name] })),
  },
};

const plainRibbon = [{ pages: 197, fill: "0.0507", current: false }];
const unfinished: Reading = { ...lanternReading, ribbon: plainRibbon, ribbonLine: undefined };

export const pagesToFill: Story = {
  ...lantern,
  reading: unfinished,
  chapters: {
    canEdit: true,
    editPages: false,
    state: "pages_to_fill",
    parts: chapterParts.map((p, i) =>
      i < 2
        ? {
            ...p,
            pages: i === 1 ? "from 4" : p.pages,
            state: i === 0 ? "finished" : "open",
          }
        : { ...p, pages: undefined, state: "open", needsStart: true },
    ),
  },
};

export const chapterProblem: Story = {
  ...lantern,
  reading: unfinished,
  chapters: {
    canEdit: true,
    editPages: true,
    state: "problems",
    parts: chapterParts.map((p) =>
      p.name === "Chapter 3"
        ? {
            ...p,
            pages: "90–150",
            state: "open",
            problem:
              "Chapter 3 starts on page 90, but Chapter 2 starts on page 101. Change one of them.",
          }
        : { ...p, state: p.finished === undefined ? "open" : "finished" },
    ),
  },
};

export const noChapters: Story = {
  ...lantern,
  reading: unfinished,
  chapters: { canEdit: true, editPages: false, state: "empty", parts: [] },
};

export const partlyRated: Story = {
  ...lantern,
  score: undefined,
  uncapped: undefined,
  rating: {
    ...lanternRating,
    craft: lanternRating.craft && { ...lanternRating.craft, value: "–", bar: undefined },
    uncapped: undefined,
    total: undefined,
    noScore: "Craft is missing. You can add it on the edit page.",
  },
  others: [],
};

export const notRated: Story = {
  ...lantern,
  score: undefined,
  uncapped: undefined,
  rating: undefined,
  others: [],
  ratingNote: undefined,
};

const names = [
  "Alder",
  "Gideon",
  "Fenwick",
  "Cassia",
  "Elowen",
  "Brannoch",
  "Dunmore",
  "Ansel",
  "Brisa",
  "Corwin",
  "Delphine",
  "Emmet",
  "Farrow",
  "Greer",
  "Hollis",
  "Isolde",
  "Jarvis",
  "Kestrel",
  "Lorne",
  "Maren",
];
export const twentyPeople: Story = {
  ...lantern,
  main: names.slice(0, 6).map((n) => ({ id: n.toLowerCase(), name: n, seen: "Vol. 2" })),
  supporting: names.slice(6).map((n) => ({ id: n.toLowerCase(), name: n, seen: "Side stories" })),
};

export const longNote: Story = {
  ...lantern,
  notes: Array.from(
    { length: 6 },
    (_, i) =>
      `${String(i + 1)}. A long made-up note about the lamp, the oil and the fog, written to run past the fold so that it has to be cut and opened again with a button.`,
  ),
};

export const threeFiles: Story = {
  ...lantern,
  files: [
    ...lantern.files,
    {
      id: "f2",
      name: "the-keepers-own-annotated-copy-of-the-long-night-with-every-margin-note.epub",
      size: "812 KB",
      added: "Added 9 Dec 2026",
      kind: "file",
    },
    {
      id: "f3",
      name: "lighthouse-sketch.png",
      size: "1.1 MB",
      added: "Added 9 Dec 2026",
      kind: "image",
    },
  ],
  blockedWords:
    "You can’t delete this story. It has 3 logged sessions, a place in the queue and 3 attached files.",
};

/** The API's answer for one of them. Only what the page reads is filled in. */
export function viewOf(story: Story): Schemas["StoryView"] {
  const { id, version, title, status, toConfirm, ...page } = story;
  return {
    id,
    version,
    title,
    status,
    toConfirm,
    page,
    arc: { number: "3" },
    cover: { show: false },
    rating: { others: [] },
    reading: { progress: {}, sessions: [] },
    characters: [],
    locations: [],
    notes: {},
    files: [],
  } as unknown as Schemas["StoryView"];
}

/** One of the library's stories: Open, the machine mark and the translator's notes. */
export const fromLibrary: Story = { ...lantern, library: translator };
