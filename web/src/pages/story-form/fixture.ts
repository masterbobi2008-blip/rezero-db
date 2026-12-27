// Made-up stories and choices for the tests only (never imported by the app). Every name is invented.
import {
  emptyValues,
  type Choice,
  type Choices,
  type ConflictRow,
  type Rubric,
  type Suggestion,
  type Values,
} from "./model";

const list = (prefix: string, labels: readonly string[]): Choice[] =>
  labels.map((label, i) => ({ id: `${prefix}${i + 1}`, label }));

const part = (code: string, name: string, min: string, max: string) => ({
  code,
  name,
  min,
  max,
  range: `${min.replace("-", "−")} to ${min.startsWith("-") ? "+" : ""}${max}`,
  span: min.startsWith("-") ? { start: "0", length: "50" } : { start: "37.5", length: "62.5" },
});

export const rubric: Rubric = {
  version: "v3",
  label: "v3",
  components: [
    part("character", "Character", "0", "5"),
    part("world", "World", "0", "5"),
    part("reach", "Reach", "0", "5"),
    part("craft", "Craft", "-3", "1"),
  ],
};

export const choices: Choices = {
  rating: rubric,
  drafts: [{ ...rubric, version: "v4", label: "v4 · Draft" }],
  arcs: list("a", ["Arc 1", "Arc 2", "Arc 3", "Arc 4", "Arc 5", "Arc 6"]),
  statuses: [
    { id: "upcoming", label: "Upcoming" },
    { id: "reading", label: "Reading" },
    { id: "completed", label: "Completed" },
    { id: "bypassed", label: "Bypassed" },
    { id: "dropped", label: "Dropped" },
  ],
  placements: list(
    "v",
    [1, 2, 3, 4, 5, 6].map((n) => `after Volume ${n}`),
  ),
  periods: list("t", ["Prequel", "Arc 1", "Between Arc 1 and 2", "Arc 2", "Arc 2.5", "IF route"]),
  sources: list("s", ["Collection", "Web novel", "Shop special", "Event special", "Other"]),
  books: list("b", [
    "Harbour Lights Vol. 1",
    "Harbour Lights Vol. 3",
    "Lanternbook 1",
    "Tide Tables Vol. 3",
    "Autumn Fair bonus 2018",
  ]),
  people: list("p", [
    "Alder",
    "Brannoch",
    "Cassia",
    "Dunmore",
    "Elowen",
    "Fenwick",
    "Gideon",
    "Hollis",
    "Isolde",
    "Jorah",
    "Linnet",
    "Maren",
  ]),
  places: list("l", ["Harbour Town", "The Old Lighthouse", "Tidewater Mill", "Quiet Ferry"]),
  camps: list("c", ["Camp Lantern", "Camp Harbour"]),
};

export const toConfirmStory: Values = {
  ...emptyValues,
  name: "The Lamplighter's Errand",
  arc: "a1",
  status: "completed",
  placement: "v1",
  pages: "10",
  source: "s1",
  period: "t2",
  book: { id: "b1", name: "Harbour Lights Vol. 1" },
  camp: { id: "c1", name: "Camp Lantern" },
  focusNote: "Alder, Cassia, Brannoch | Harbour Town",
  people: [
    { id: "p1", name: "Alder", role: "main" },
    { id: "p3", name: "Cassia", role: "supporting" },
    { id: "p2", name: "Brannoch", role: "supporting" },
  ],
  places: [{ id: "l1", name: "Harbour Town" }],
};

export const fullStory: Values = {
  ...toConfirmStory,
  name: "The Lantern Keeper's Long Night",
  arc: "a3",
  status: "reading",
  placement: "v6",
  pages: "197",
  source: "s1",
  period: "t1",
  book: { id: "b3", name: "Lanternbook 1" },
  camp: { id: "c2", name: "Camp Harbour" },
  focusNote: "Alder, Gideon | a night in the lighthouse",
  people: [
    { id: "p1", name: "Alder", role: "main" },
    { id: "p7", name: "Gideon", role: "main" },
    { id: "p6", name: "Fenwick", role: "main" },
    { id: "p3", name: "Cassia", role: "supporting" },
    { id: "p5", name: "Elowen", role: "supporting" },
    { id: "p4", name: "Dunmore", role: "supporting" },
  ],
  places: list("l", ["Harbour Town", "The Old Lighthouse", "Tidewater Mill"]).map((c) => ({
    id: c.id,
    name: c.label,
  })),
  notes:
    "A slow night with the lamp turned low. The keeper talks more than usual, and the tide does the rest.\n\nWorth a second look once the next one is out.",
};

export const twelvePeople: Values = {
  ...fullStory,
  people: choices.people.map((c, i) => ({
    id: c.id,
    name: c.label,
    role: i < 3 ? "main" : "supporting",
  })),
};

export const ratedStory: Values = {
  ...fullStory,
  rating: {
    values: { character: "2.50", world: "1.10", reach: "2.60", craft: "0.30" },
    ratedOn: "2026-11-03",
    datePicked: false,
  },
  drafts: [{ version: "v4", values: { character: "", world: "", reach: "", craft: "" } }],
  noteRated: "A made-up reason.",
  noteUnscored: "",
};

export const longName = `${"The Very Long Account of the Lamplighter Who Walked the Harbour Wall ".repeat(2)}and Came Home Late Again`;

export const typedByHand: Values = {
  ...emptyValues,
  name: "The Cartographer's Apprentice",
  arc: "a2",
};

/** Stories of a made-up library, as the server offers them. */
export const librarySuggestions: Suggestion[] = [
  {
    id: "00000000-0000-4000-8000-0000000000a1",
    title: "Lamps on the Quay",
    arc: "a2",
    line: "Arc 2 · 24 pages",
    pages: "24",
    about: false,
  },
  {
    id: "00000000-0000-4000-8000-0000000000a2",
    title: "Lamps on the Weir",
    arc: "a3",
    line: "Arc 3 · about 31 pages",
    pages: "31",
    about: true,
    translation: "Machine translation",
  },
];

export const conflictRows: ConflictRow[] = [
  { field: "status", label: "Status", yours: "Completed", theirs: "Reading", changed: false },
  { field: "pages", label: "Pages", yours: "12", theirs: "11", changed: true },
  {
    field: "people",
    label: "People",
    yours: "Main: Alder\nSupporting: Cassia",
    theirs: "Main: Alder\nSupporting: Cassia, Hollis",
    changed: false,
  },
];
