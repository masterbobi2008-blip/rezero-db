import type { Schemas } from "../../api/client";

type Books = Schemas["VolumeBook"][];
type State = Schemas["VolumeState"];

// Made-up stand-ins for the server's answers, for tests only (the app never imports them): 30
// volumes, six finished, every title invented and every number written out. Nothing above Volume
// 6 has more than its number.

const inArcs: readonly (readonly number[])[] = [
  [1],
  [2, 3],
  [4, 5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14, 15],
  [16, 17, 18, 19, 20],
  [21, 22, 23, 24, 25],
  [26, 27, 28, 29, 30],
];
const heights: Record<number, string> = {
  1: "86",
  2: "93.24",
  3: "96.62",
  4: "89.38",
  5: "98.55",
  6: "100",
};
const said: Record<State, string> = {
  finished: "finished",
  reading: "reading now",
  next: "next",
  ahead: "not reached yet",
};

/** The shelf with volumes 1 to `finished` read, and the one after it being read or next. */
export function shelfOf(finished: number, then: "reading" | "next"): Schemas["VolumeShelfArc"][] {
  const stateOf = (n: number): State => {
    if (n <= finished) return "finished";
    if (n === finished + 1) return then;
    return n === finished + 2 && then === "reading" ? "next" : "ahead";
  };
  const positions = ["1", "1", "0.5", "0", "0", "0", "0"];
  return inArcs.map((numbers, i) => ({
    number: i + 1,
    label: `Arc ${String(i + 1)}`,
    position: positions[i] ?? "0",
    books: numbers.map((number): Books[number] => {
      const state = stateOf(number);
      return {
        number,
        state,
        label: `Volume ${String(number)}, ${said[state]}`,
        height: heights[number] ?? "95",
      };
    }),
  }));
}

const plainCover: Schemas["Cover"] = { shown: false };
const row = (
  number: number,
  state: State,
  status: string,
  line = "",
  fill?: string,
): Schemas["VolumeRow"] => ({
  number,
  name: `Volume ${String(number)}`,
  state,
  status,
  line,
  fill,
  cover: plainCover,
});

const ahead: Schemas["VolumesAhead"] = {
  label: "Arcs 4 to 7",
  line: "Volumes 10 to 30 · not reached yet",
  arcs: inArcs
    .slice(3)
    .map((numbers, i) => ({ label: `Arc ${String(i + 4)}`, numbers: [...numbers] })),
};

export const sampleVolumes: Schemas["VolumesView"] = {
  title: "6 of 30 volumes read",
  line: "Volume 7 is next · 1,370 mainline pages read",
  at: 7,
  shelf: shelfOf(6, "next"),
  arcs: [
    {
      number: 1,
      label: "Arc 1",
      line: "1 of 1 read · 198 pages · 9 days",
      open: false,
      volumes: [row(1, "finished", "Finished", "198 pages")],
    },
    {
      number: 2,
      label: "Arc 2",
      line: "2 of 2 read · 460 pages · 21 days",
      open: false,
      volumes: [
        row(2, "finished", "Finished", "228 pages"),
        row(3, "finished", "Finished", "232 pages"),
      ],
    },
    {
      number: 3,
      label: "Arc 3",
      line: "3 of 6 read · 712 pages · 35 days",
      open: true,
      volumes: [
        row(4, "finished", "Finished", "212 pages"),
        row(5, "finished", "Finished", "250 pages"),
        row(6, "finished", "Finished", "256 pages"),
        row(7, "next", "Next", "250 pages"),
        row(8, "ahead", "Not reached yet"),
        row(9, "ahead", "Not reached yet"),
      ],
    },
  ],
  ahead,
};

/** Volume 7 being read. */
export const readingVolumes: Schemas["VolumesView"] = {
  ...sampleVolumes,
  line: "Reading Volume 7 · 1,410 mainline pages read",
  shelf: shelfOf(6, "reading"),
  arcs: sampleVolumes.arcs.map((arc) => ({
    ...arc,
    volumes: arc.volumes.map((v) => {
      if (v.number === 7) return row(7, "reading", "Reading now", "40 of 250 pages", "0.16");
      return v.number === 8 ? row(8, "next", "Next") : v;
    }),
  })),
};

const day = (d: number, month: string, finished = false, last = false): Schemas["VolumeDay"] => ({
  day: String(d),
  said: `${String(d)} ${month}${finished ? ", finished" : ""}`,
  finished,
  month: last ? month.slice(0, 3) : undefined,
});

const part = (
  p: Partial<Schemas["VolumePart"]> & Pick<Schemas["VolumePart"], "name" | "short" | "size">,
): Schemas["VolumePart"] => ({
  state: "finished",
  fill: "1",
  needsStart: false,
  pages: `${String(p.size)} pages`,
  days: [],
  ...p,
});

const finishedParts: Schemas["VolumePart"][] = [
  part({
    name: "Prologue",
    short: "P",
    title: "Low Tide",
    size: 12,
    span: "p. 1–12",
    line: "12 pages in 0.7 days · 17.1 a day",
    days: [day(3, "October", true, true)],
  }),
  part({
    name: "Chapter 1",
    short: "1",
    title: "The Harbour Gate",
    size: 52,
    span: "p. 13–64",
    line: "52 pages in 2.8 days · 18.6 a day",
    days: [day(3, "October"), day(4, "October"), day(6, "October", true, true)],
  }),
  part({
    name: "Chapter 2",
    short: "2",
    title: "Salt on the Stairs",
    size: 54,
    span: "p. 65–118",
    line: "54 pages in 3 days · 18.0 a day",
    days: [day(6, "October"), day(9, "October"), day(14, "October", true, true)],
  }),
  part({
    name: "Chapter 3",
    short: "3",
    title: "What the Lamps Remember",
    size: 58,
    span: "p. 119–176",
    line: "58 pages in 3.2 days · 18.1 a day",
    days: [day(14, "October"), day(15, "October"), day(19, "October", true, true)],
  }),
  part({
    name: "Chapter 4",
    short: "4",
    title: "The Long Way Home",
    size: 62,
    span: "p. 177–238",
    line: "62 pages in 3.4 days · 18.2 a day",
    days: [day(20, "October"), day(24, "October"), day(27, "October", true, true)],
  }),
  part({
    name: "Epilogue",
    short: "E",
    title: "High Tide",
    size: 18,
    span: "p. 239–256",
    line: "18 pages in 0.9 days · 20.0 a day",
    days: [day(28, "October", true, true)],
  }),
];

const readingParts = finishedParts.map((p, i): Schemas["VolumePart"] => {
  if (i < 3) return p;
  if (i === 3) {
    return {
      ...p,
      state: "current",
      fill: "0.4138",
      line: "24 of 58 pages · 34 pages to its end",
      days: [day(14, "October"), day(15, "October", false, true)],
    };
  }
  return { ...p, state: "open", fill: "0", title: undefined, line: "Not read yet", days: [] };
});

const score = (
  shown: string,
  number: number,
  name: Schemas["ScoreBand"]["name"],
  range: string,
) => ({
  exact: shown,
  shown,
  band: { number, name, range, label: `Score band ${range}` },
});

export const after6: Schemas["VolumeAfterItem"][] = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    kind: "finished",
    title: "The Tabby's Sunny Tricks",
    story: true,
    word: "Finished",
    line: "11 pages",
    score: score("6.99", 5, "teal", "6–7.99"),
    inQueue: false,
    at: 6,
    moveTo: [1, 2, 3, 4, 5, 6],
    canMoveToNone: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    kind: "finished",
    title: "The Glass Orchard",
    story: true,
    word: "Finished",
    line: "11 pages",
    score: score("5.44", 4, "green", "5–5.99"),
    inQueue: false,
    at: 6,
    moveTo: [1, 2, 3, 4, 5, 6],
    canMoveToNone: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    kind: "reading",
    title: "The Lantern Keeper's Long Night",
    story: true,
    word: "Reading",
    line: "142 of 156 pages · done by 18 Dec 2026",
    inQueue: true,
    at: 6,
    moveTo: [1, 2, 3, 4, 5, 6],
    canMoveToNone: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    kind: "queued",
    title: "A Quiet Night Before the Voyage",
    story: true,
    word: "In the queue",
    line: "8 pages · 2 Jan 2027",
    inQueue: true,
    at: 6,
    moveTo: [6, 7],
    canMoveToNone: false,
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    kind: "queued",
    title: "The author's afterword",
    story: false,
    word: "In the queue",
    line: "6 pages · 3 Jan 2027",
    inQueue: true,
    moveTo: [],
    canMoveToNone: false,
  },
];

const addable: Schemas["VolumeAddable"][] = [
  ["11", "Ashes on the Northern Road", "after Volume 5", 5],
  ["12", "Cassia Counts the Stars", "after Volume 1", 1],
  ["13", "Harbour in Winter", "no volume", undefined],
  ["14", "The Lamplighter's Errand", "after Volume 1", 1],
  ["15", "The Quiet Festival", "after Volume 3", 3],
  ["16", "The Salt Merchant's Road", "after Volume 5", 5],
].map(([id, title, place, at]) => ({
  id: `10000000-0000-4000-8000-0000000000${String(id)}`,
  title: String(title),
  place: String(place),
  at: typeof at === "number" ? at : undefined,
  search: String(title).toLowerCase().replaceAll("'", ""),
}));

/** Volume 6, finished. */
export const volume6: Schemas["VolumeView"] = {
  number: 6,
  name: "Volume 6",
  title: "Volume 6",
  state: "finished",
  status: "Finished",
  work: "20000000-0000-4000-8000-000000000006",
  before: 5,
  after: 7,
  shelf: shelfOf(6, "next"),
  cover: plainCover,
  canLog: false,
  facts: [
    { label: "State", value: "Finished" },
    { label: "Read", value: "3 Oct – 28 Oct 2026" },
    { label: "Pages", value: "256" },
    { label: "Days read", value: "14" },
    { label: "Pages a day", value: "18.3" },
  ],
  pages: "256 pages",
  chapters: {
    canEdit: true,
    editPages: true,
    state: "complete",
    note: "6 parts",
    parts: finishedParts,
    open: 0,
    total: "256 pages in 14 days · 18.3 a day",
  },
  stories: { title: "After Volume 6", note: "5 items", items: after6, canAdd: true },
  details: [
    { label: "Edition", value: "Paperback, 2nd printing" },
    { label: "Pages", value: "256" },
    { label: "First text page", value: "1" },
    { label: "Notes", value: "A made-up note about this copy." },
  ],
  edit: {
    pages: "256",
    firstTextPage: "1",
    edition: "Paperback, 2nd printing",
    notes: "A made-up note about this copy.",
  },
  moreEdit: true,
  addable,
};

/** Volume 6 being read, at 142 of 256 pages. */
export const volume6Reading: Schemas["VolumeView"] = {
  ...volume6,
  state: "reading",
  status: "Reading now · 142 of 256 pages",
  shelf: shelfOf(5, "reading"),
  canLog: true,
  fill: "0.5547",
  facts: [
    { label: "Started", value: "3 Oct 2026" },
    { label: "Days read", value: "8" },
    { label: "Pages a day", value: "17.8" },
    { label: "Pages left", value: "114" },
  ],
  chapters: {
    canEdit: true,
    editPages: true,
    state: "complete",
    note: "6 parts",
    parts: readingParts,
    open: 3,
  },
};

/** The next volume: in the queue, its pages not known. */
export const volume7: Schemas["VolumeView"] = {
  number: 7,
  name: "Volume 7",
  title: "Volume 7 is next",
  state: "next",
  status: "Next",
  work: "20000000-0000-4000-8000-000000000007",
  before: 6,
  after: 8,
  shelf: shelfOf(6, "next"),
  cover: plainCover,
  canLog: true,
  facts: [],
  queue: { words: "#4 in your Reading Queue" },
  stories: {
    title: "After Volume 7",
    note: "2 in your queue",
    items: after6
      .slice(3)
      .map((item) => ({ ...item, at: 7, line: item.line.split(" · ")[0] ?? "" })),
    canAdd: false,
  },
  details: [],
  edit: { pages: "", firstTextPage: "", edition: "", notes: "" },
  moreEdit: false,
  addable: [],
};

/** A volume not reached, not in the queue. */
export const volume8: Schemas["VolumeView"] = {
  ...volume7,
  number: 8,
  name: "Volume 8",
  title: "Volume 8",
  state: "ahead",
  status: "Not reached yet",
  work: "20000000-0000-4000-8000-000000000008",
  before: 7,
  after: 9,
  canLog: false,
  queue: undefined,
  stories: undefined,
};

/** Volume 5: its chapters have no start pages yet. */
export const volume5: Schemas["VolumeView"] = {
  ...volume6,
  number: 5,
  name: "Volume 5",
  title: "Volume 5",
  work: "20000000-0000-4000-8000-000000000005",
  before: 4,
  after: 6,
  chapters: {
    canEdit: true,
    editPages: false,
    state: "pagesToFill",
    note: "3 parts",
    open: 0,
    parts: ["Prologue", "Chapter 1", "Epilogue"].map((name) => ({
      name,
      short: name.slice(0, 1),
      state: "open",
      size: 0,
      fill: "0",
      needsStart: true,
      days: [],
    })),
  },
  stories: { title: "After Volume 5", note: "1 story", items: after6.slice(0, 1), canAdd: true },
};

/** Volume 4: no chapters, and no stories after it. */
export const volume4: Schemas["VolumeView"] = {
  ...volume6,
  number: 4,
  name: "Volume 4",
  title: "Volume 4",
  work: "20000000-0000-4000-8000-000000000004",
  before: 3,
  after: 5,
  chapters: { canEdit: true, editPages: false, state: "empty", note: "", parts: [], open: 0 },
  stories: { title: "After Volume 4", note: "", items: [], canAdd: true },
};
