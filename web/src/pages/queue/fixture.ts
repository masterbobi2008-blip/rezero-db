import type { Schemas } from "../../api/client";

type Item = Schemas["QueueItem"];
type View = Schemas["QueueView"];

// Made-up stand-ins for the server's answers, for tests only (the app never imports them): the
// picks' sample queue, with invented titles. Nothing above Volume 6 has more than its number.

const cover: Schemas["Cover"] = { shown: false };
type Band = Schemas["ScoreBand"];
const bands = {
  teal: { number: 5, name: "teal", range: "6–7.99", label: "Score band 6–7.99" },
  ocean: { number: 6, name: "ocean", range: "8–8.99", label: "Score band 8–8.99" },
  sapphire: { number: 7, name: "sapphire", range: "9–10", label: "Score band 9–10" },
} satisfies Record<string, Band>;
const score = (shown: string, band: keyof typeof bands): Schemas["Score"] => ({
  exact: shown,
  shown,
  band: bands[band],
});
const story = (id: string, name: string, more: Partial<Item>): Item => ({
  id,
  kind: "story",
  work: `story-${id}`,
  name,
  pagesValue: "",
  started: false,
  line: "",
  ...more,
});

export const ashes = story("ashes", "Ashes on the Northern Road", {
  cover,
  score: score("6.40", "teal"),
  pages: "14 pages left",
  pagesValue: "156",
  started: true,
  date: "18 Dec",
  line: "#41 in your queue · 1.1 reading days · day 171 of your journey",
});
export const lantern = story("lantern", "The Lantern Keeper's Long Night", {
  score: score("10.00", "sapphire"),
  pages: "187 pages",
  pagesValue: "187",
  date: "1 Jan 2027",
  line: "#42 in your queue · 14.4 reading days · day 185 of your journey",
});
export const quietNight = story("quiet-night", "A Quiet Night Before the Voyage", {
  score: score("6.06", "teal"),
  pages: "8 pages",
  pagesValue: "8",
  date: "2 Jan",
  line: "#43 in your queue · 0.6 reading days · day 186 of your journey",
});
export const volume7: Item = {
  id: "volume-7",
  kind: "volume",
  volume: 7,
  name: "Volume 7",
  cover,
  pages: "250 pages",
  pagesValue: "250",
  started: false,
  date: "21 Jan",
  dates: "2 Jan – 21 Jan 2027",
  line: "#44 in your queue · 19.2 reading days · day 205 of your journey",
};
export const festival = story("festival", "The Quiet Festival", {
  score: score("6.11", "teal"),
  pages: "22 pages",
  pagesValue: "22",
  date: "22 Jan",
  line: "#45 in your queue · 1.7 reading days · day 206 of your journey",
});
export const map = story("map", "A Map Without Names", {
  score: score("8.70", "ocean"),
  pages: "74 pages",
  pagesValue: "74",
  date: "28 Jan",
  line: "#46 in your queue · 5.7 reading days · day 212 of your journey",
});
export const programme: Item = {
  id: "programme",
  kind: "typed",
  name: "Autumn Fair programme",
  pages: "20 pages",
  pagesValue: "20",
  started: false,
  date: "30 Jan",
  line: "#47 in your queue · 1.5 reading days · day 214 of your journey",
};

const read = (id: string, name: string, more: Partial<Schemas["QueueRead"]> = {}) => ({
  id: `read-${id}`,
  work: `story-${id}`,
  name,
  ...more,
});
const book = (volume: number, items: Schemas["QueueRead"][]): Schemas["QueueBook"] => ({
  volume,
  name: `Volume ${String(volume)}`,
  note: items.length === 1 ? "1 item" : `${String(items.length)} items`,
  cover,
  items: [
    { id: `read-v${String(volume)}`, volume, name: `Volume ${String(volume)}` },
    ...items,
  ].slice(0, Math.max(items.length, 1)),
});
const history: Schemas["QueueHistory"] = {
  note: "13 items",
  books: [
    book(1, [read("a", "The Kite Tournament"), read("b", "An Errand at Noon")]),
    book(2, [read("c", "Rain on the Market")]),
    book(3, [
      read("d", "Three Letters Home", { score: score("8.10", "ocean") }),
      read("e", "The Second Bell"),
      read("f", "A Door in the Hill", { word: "Bypassed" }),
    ]),
    book(4, [read("g", "Morning Again"), read("h", "The Last Tea of Summer")]),
    book(5, [read("i", "A Very Long Title About a Lamplighter Who Forgot Which Lamps Were Lit")]),
    book(6, [
      read("j", "The Silver Thimble", { score: score("6.90", "teal") }),
      read("k", "An Evening of Riddles"),
      read("l", "Footsteps in the Archive"),
      read("m", "The Long Way to the Ferry"),
    ]),
  ],
};

const road: Schemas["QueueRoad"] = {
  end: "1",
  done: "30 Jan",
  lights: [
    { at: "0.0243", wide: true, phone: false },
    { at: "0.3496", wide: true, phone: true },
    { at: "0.3635", wide: true, phone: false },
    { at: "0.7983", wide: true, phone: true },
    { at: "0.8365", wide: true, phone: false },
    { at: "0.9652", wide: true, phone: false },
  ],
  words: [{ at: "0.3635", top: "Volume 7", under: "from 2 Jan", wide: true, phone: true }],
};

/** Everything as it usually is. */
export const sampleQueue: View = {
  version: "v1",
  seen: "ashes:171",
  title: "575 pages left · done by 30 Jan 2027",
  finish: "Done by 30 Jan 2027",
  day: "Day 214 of your journey",
  pace: { words: "at 13.0 pages a day (measured)", value: "", measured: "13.0" },
  road,
  current: {
    item: ashes,
    state: "Reading now",
    reading: true,
    line: "142 of 156 pages · about 2 reading days",
    fill: "0.9103",
  },
  start: { title: "After Volume 6", add: "Add after Volume 6", volume: 6, cover },
  items: [lantern, quietNight, volume7, festival, map, programme],
  suggestions: [],
  history,
};

/** After the map moved behind the lantern keeper. */
export const movedQueue: View = {
  ...sampleQueue,
  version: "v2",
  seen: "ashes:171,map:191",
  items: [
    lantern,
    { ...map, date: "7 Jan", mark: { earlier: true, words: "21 days earlier" } },
    { ...quietNight, date: "7 Jan", mark: { earlier: false, words: "5 days later" } },
    {
      ...volume7,
      date: "27 Jan",
      dates: "7 Jan – 27 Jan 2027",
      mark: { earlier: false, words: "6 days later" },
    },
    { ...festival, date: "28 Jan", mark: { earlier: false, words: "6 days later" } },
    programme,
  ],
};

export const places: Schemas["QueuePlaces"] = {
  places: [
    { after: "ashes", date: "24 Dec" },
    { after: "lantern", date: "7 Jan" },
    { after: "quiet-night", date: "7 Jan" },
    { after: "volume-7", date: "27 Jan" },
    { after: "festival", date: "28 Jan" },
    { after: "programme", date: "30 Jan" },
  ],
};

export const suggestions: Schemas["QueueSuggestion"][] = [
  { volume: 7, name: "Volume 7", line: "the next volume" },
  {
    story: "story-ferry",
    name: "The Ferryman's Almanac",
    line: "64 pages",
    score: score("8.40", "ocean"),
  },
  {
    story: "story-paper",
    name: "Paper Boats",
    line: "pages unknown",
    score: score("6.90", "teal"),
  },
];

/** Nothing after the current item. */
export const almostRead: View = {
  ...sampleQueue,
  title: "14 pages left · done by 18 Dec 2026",
  finish: "Done by 18 Dec 2026",
  day: "Day 171 of your journey",
  road: { ...road, lights: [], words: [], done: "18 Dec" },
  items: [],
  suggestions,
};

export const emptyQueue: View = {
  version: "v0",
  seen: "",
  title: "What do you want to read first?",
  pace: { words: "at a pace of your own", value: "" },
  items: [],
  suggestions,
};

/** Something in it has no page count yet, and the group stands before any volume. */
export const unknownPages: View = {
  ...sampleQueue,
  uncounted: "1 item without pages isn’t counted",
  start: { title: "Up first", add: "Add here", label: { item: "ashes", value: "" } },
  items: [
    lantern,
    story("ferry", "The Ferryman's Almanac", {
      score: score("8.40", "ocean"),
      line: "#43 in your queue",
    }),
    volume7,
    festival,
  ],
};

const plain = sampleQueue;
export const triedPace: Schemas["QueuePaceTried"] = {
  save: "Save 20 a day",
  words: "trying 20 pages a day",
  line: "Done 16 days earlier. Leave it empty to use your measured 13.0.",
  queue: {
    ...plain,
    title: "575 pages left · done by 14 Jan 2027",
    finish: "Done by 14 Jan 2027",
    day: "Day 198 of your journey",
    road: {
      end: "0.6522",
      done: "14 Jan",
      lights: [
        { at: "0.0161", wide: true, phone: false },
        { at: "0.2289", wide: true, phone: true },
        { at: "0.522", wide: true, phone: true },
      ],
      words: [{ at: "0.238", top: "Volume 7", under: "from 27 Dec", wide: true, phone: false }],
    },
    items: [{ ...lantern, date: "27 Dec" }, { ...quietNight, date: "27 Dec" }, volume7, festival],
  },
};

export const found: Schemas["QueueFound"] = {
  volumes: [],
  stories: [
    {
      story: "story-ferry",
      name: "The Ferryman's Almanac",
      line: "64 pages",
      score: score("8.40", "ocean"),
    },
  ],
  library: [
    {
      library: "library-1",
      name: "The Lamplighter's Cat",
      line: "Arc 3 · 31 pages · Machine translation",
    },
  ],
};
export const nothingFound: Schemas["QueueFound"] = { volumes: [], stories: [], library: [] };

/** What a save answers. */
export function saved(
  queue: View,
  message: string,
  more: Partial<Schemas["QueueSaved"]> = {},
): Schemas["QueueSaved"] {
  return {
    message,
    said: `${message}. Done by 7 Jan. 3 other dates changed.`,
    canUndo: true,
    queue,
    ...more,
  };
}
