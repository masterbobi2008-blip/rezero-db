import { bandRanges } from "../../design/tokens";
import type { Schemas } from "../../api/client";
import type { SideView, Status, Story } from "./model";

// A made-up stand-in for the server's answer, for tests only (the app never imports it): 24
// stories in 3 arcs, nothing above Volume 6. Titles, books, names, camps and places are all
// invented. Every number is written out, none worked out.

type Ref = Schemas["EntityRef"];

const bandNames: Schemas["ScoreBand"]["name"][] = [
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "ocean",
  "sapphire",
];

function score(shown: string, band: number, uncapped?: string): Schemas["ScoreLine"] {
  return {
    score: {
      exact: shown,
      shown,
      band: {
        number: band,
        name: bandNames[band - 1] ?? "red",
        range: bandRanges[band - 1] ?? "",
        label: `Score band ${bandRanges[band - 1] ?? ""}`,
      },
    },
    uncapped: { exact: uncapped ?? shown, shown: uncapped ?? shown },
    showUncapped: uncapped !== undefined,
  };
}

const ref = (id: string, name: string): Ref => ({ id, name });

const chars = {
  A: ref("alder", "Alder"),
  B: ref("brannoch", "Brannoch"),
  C: ref("cassia", "Cassia"),
  D: ref("dunmore", "Dunmore"),
  E: ref("elowen", "Elowen"),
  F: ref("fenwick", "Fenwick"),
  G: ref("gideon", "Gideon"),
} as const;
const lantern = ref("lantern", "Camp Lantern");
const harbour = ref("harbour", "Camp Harbour");

const place = {
  mill: ref("mill", "The Old Mill"),
  steps: ref("steps", "Harbour Steps"),
  road: ref("road", "North Road"),
  point: ref("point", "Lighthouse Point"),
  archive: ref("archive", "Archive Hall"),
} as const;

/** Made-up aliases, so a search finds a character by another name. */
const aliases: Record<string, string> = { alder: "the lamplighter", cassia: "little star" };

interface Row {
  id: number;
  title: string;
  type: string;
  book?: string;
  status: Status;
  score?: Schemas["ScoreLine"];
  pages?: number;
  placement?: number;
  chars: Ref[];
  camp?: Ref;
  toConfirm?: boolean;
  arc: 1 | 2 | 3;
  cover?: "hidden";
  progress?: Story["progress"];
  /** Characters in the story who aren't main ones. */
  others?: Ref[];
  places?: Ref[];
  focus?: string;
}

const rows: Row[] = [
  {
    id: 1,
    arc: 1,
    title: "The Lamplighter's Errand",
    type: "Collection",
    book: "Harbour Lights Vol. 1",
    status: "completed",
    score: score("5.08", 4),
    pages: 10,
    placement: 1,
    chars: [chars.A],
    camp: lantern,
    toConfirm: true,
    places: [place.steps],
    focus: "An evening errand with a lamp.",
  },
  {
    id: 2,
    arc: 1,
    title: "A Ferry Too Early",
    type: "Collection",
    book: "Harbour Lights Vol. 1",
    status: "completed",
    score: score("1.71", 1),
    pages: 9,
    placement: 1,
    chars: [chars.B],
    camp: lantern,
    toConfirm: true,
    places: [place.steps],
  },
  {
    id: 3,
    arc: 1,
    title: "Cassia Counts the Stars",
    type: "Bonus story",
    book: "Tide Tables Vol. 2",
    status: "completed",
    score: score("7.21", 5),
    pages: 9,
    placement: 1,
    chars: [chars.C],
    camp: lantern,
    toConfirm: true,
    focus: "Counting from a rooftop.",
  },
  {
    id: 4,
    arc: 1,
    title: "The Tinker's Busy Week",
    type: "Shop bonus",
    book: "Tide Tables Vol. 2",
    status: "upcoming",
    score: score("5.78", 4),
    pages: 8,
    placement: 1,
    chars: [chars.D],
    camp: harbour,
    toConfirm: true,
  },
  {
    id: 5,
    arc: 1,
    title: "A Long Morning at the Mill That Takes Two Lines to Read",
    type: "Bonus story",
    book: "Tide Tables Vol. 2",
    status: "completed",
    score: score("6.80", 5),
    pages: 13,
    placement: 1,
    chars: [chars.A],
    camp: lantern,
    toConfirm: true,
    places: [place.mill],
  },
  {
    id: 6,
    arc: 1,
    title: "An Alternate Ending",
    type: "Web novel",
    status: "bypassed",
    chars: [chars.A, chars.C],
    toConfirm: true,
  },
  {
    id: 7,
    arc: 2,
    title: "Elowen's Winter Lessons",
    type: "Collection",
    book: "Harbour Lights Vol. 2",
    status: "completed",
    score: score("2.76", 2),
    pages: 8,
    placement: 2,
    chars: [chars.E],
    camp: lantern,
  },
  {
    id: 8,
    arc: 2,
    title: "The Lamp-Lit Study Circle",
    type: "Collection",
    book: "Harbour Lights Vol. 2",
    status: "completed",
    score: score("3.54", 2),
    pages: 12,
    placement: 2,
    chars: [chars.B],
    camp: lantern,
    places: [place.archive],
  },
  {
    id: 9,
    arc: 2,
    title: "Tea Leaves for Beginners",
    type: "Collection",
    book: "Harbour Lights Vol. 2",
    status: "completed",
    score: score("3.93", 2),
    pages: 10,
    placement: 2,
    chars: [chars.C],
    camp: lantern,
  },
  {
    id: 10,
    arc: 2,
    title: "The Clerk's Splendid Year",
    type: "Bonus story",
    book: "Tide Tables Vol. 3",
    status: "completed",
    score: score("1.25", 1),
    pages: 9,
    placement: 2,
    chars: [chars.A],
    camp: lantern,
  },
  {
    id: 11,
    arc: 2,
    title: "The Boathouse Party: Evening Edition",
    type: "Bonus story",
    book: "Tide Tables Vol. 3",
    status: "bypassed",
    score: score("1.24", 1),
    pages: 9,
    placement: 2,
    chars: [chars.E, chars.B, chars.C, chars.D],
    camp: lantern,
    toConfirm: true,
  },
  {
    id: 12,
    arc: 2,
    title: "A Lost Letter in the Archive",
    type: "Event special",
    book: "Spring Fair bonus 2017",
    status: "completed",
    score: score("4.69", 3),
    pages: 10,
    placement: 3,
    chars: [chars.D],
    camp: harbour,
    places: [place.archive],
  },
  {
    id: 13,
    arc: 2,
    title: "The Quiet Festival",
    type: "Event special",
    book: "Spring Fair bonus 2017",
    status: "upcoming",
    score: score("6.11", 5),
    pages: 22,
    placement: 3,
    chars: [chars.A, chars.E],
    camp: lantern,
  },
  {
    id: 14,
    arc: 2,
    title: "Fenwick's Day Off",
    type: "Collection",
    book: "Harbour Lights Vol. 3",
    status: "upcoming",
    score: score("4.44", 3),
    pages: 11,
    placement: 4,
    chars: [chars.F],
  },
  {
    id: 15,
    arc: 2,
    title: "A Map Without Names",
    type: "Web novel",
    status: "upcoming",
    score: score("8.70", 6),
    pages: 74,
    chars: [chars.A],
    cover: "hidden",
    places: [place.road],
  },
  {
    id: 16,
    arc: 2,
    title: "Notes From the Lighthouse",
    type: "Event special",
    book: "Autumn Fair bonus 2018",
    status: "upcoming",
    score: score("0.79", 1),
    pages: 3,
    chars: [],
    places: [place.point],
  },
  {
    id: 17,
    arc: 3,
    title: "The Harbour Master's Promise",
    type: "Collection",
    book: "Harbour Lights Vol. 4",
    status: "completed",
    score: score("7.99", 5),
    pages: 10,
    placement: 5,
    chars: [chars.G],
    others: [chars.D],
    camp: harbour,
    places: [place.steps],
  },
  {
    id: 18,
    arc: 3,
    title: "The Salt Merchant's Road",
    type: "Collection",
    book: "Harbour Lights Vol. 4",
    status: "completed",
    score: score("8.39", 6),
    pages: 9,
    placement: 5,
    chars: [chars.G],
    camp: harbour,
    places: [place.road],
  },
  {
    id: 19,
    arc: 3,
    title: "The Cartographer Meets Cats",
    type: "Bonus story",
    book: "Tide Tables Vol. 4",
    status: "completed",
    score: score("9.13", 7),
    pages: 70,
    placement: 5,
    chars: [chars.G],
    camp: harbour,
  },
  {
    id: 20,
    arc: 3,
    title: "A Quiet Night Before the Voyage",
    type: "Bonus story",
    book: "Tide Tables Vol. 5",
    status: "upcoming",
    score: score("6.06", 5),
    pages: 8,
    placement: 6,
    chars: [chars.A],
    camp: lantern,
    toConfirm: true,
    cover: "hidden",
  },
  {
    id: 21,
    arc: 3,
    title: "The Tabby's Sunny Tricks",
    type: "Collection",
    book: "Harbour Lights Vol. 1",
    status: "completed",
    score: score("6.99", 5),
    pages: 11,
    placement: 6,
    chars: [chars.F],
    camp: lantern,
  },
  {
    id: 22,
    arc: 3,
    title: "The Lantern Keeper's Long Night",
    type: "Special volume",
    book: "Lanternbook 1",
    status: "reading",
    score: score("10.00", 7, "10.43"),
    pages: 197,
    placement: 6,
    chars: [chars.A, chars.G, chars.F],
    camp: harbour,
    toConfirm: true,
    places: [place.point],
    progress: { done: 10, total: 197, cell: "10 / 197", words: "10 of 197 pages" },
  },
  {
    id: 23,
    arc: 3,
    title: "The Glass Orchard",
    type: "Collection",
    book: "Harbour Lights Vol. 5",
    status: "completed",
    score: score("5.44", 4),
    pages: 11,
    placement: 6,
    chars: [chars.B],
    camp: harbour,
  },
  {
    id: 24,
    arc: 3,
    title: "Ashes on the Northern Road",
    type: "Bonus story",
    book: "Tide Tables Vol. 5",
    status: "reading",
    score: score("5.71", 4),
    pages: 156,
    placement: 6,
    chars: [chars.C],
    camp: harbour,
    places: [place.road],
    progress: { done: 142, total: 156, cell: "142 / 156", words: "142 of 156 pages" },
  },
];

function story(r: Row): Story {
  const places = r.places ?? [];
  const everyone = [...r.chars, ...(r.others ?? [])];
  const searchText = [
    r.title,
    r.focus ?? "",
    ...everyone.flatMap((c) => [c.name, aliases[c.id] ?? ""]),
    ...places.map((p) => p.name),
    r.camp?.name ?? "",
  ]
    .join("\n")
    .toLowerCase()
    .replace(/['’]/g, "");
  return {
    id: `sample-${String(r.id)}`,
    title: r.title,
    status: r.status,
    arc: { number: r.arc, label: `Arc ${String(r.arc)}` },
    score: r.score,
    pages: r.pages,
    placement: r.placement,
    source: { type: r.type, book: r.book },
    mainCharacters: r.chars,
    characterIds: everyone.map((c) => c.id),
    camp: r.camp,
    toConfirm: r.toConfirm === true,
    cover: { shown: false },
    coverKind: r.cover ?? "coming",
    progress: r.progress,
    places,
    searchText,
  };
}

const banner = (number: number, stories: number, scored: number, shown: string, band: number) => ({
  arc: { number, label: `Arc ${String(number)}` },
  stories,
  scored,
  average: score(shown, band).score,
});

export const sampleView: SideView = {
  rubric: { code: "v3", name: "Made-up rubric", status: "current" },
  density: "comfortable",
  stories: rows.map(story),
  arcs: [banner(1, 6, 5, "5.3", 4), banner(2, 10, 10, "3.7", 2), banner(3, 8, 8, "7.5", 5)],
  statuses: [],
  filters: {
    placements: [1, 2, 3, 4, 5, 6],
    sources: [
      "Collection",
      "Bonus story",
      "Shop bonus",
      "Event special",
      "Special volume",
      "Web novel",
    ],
    camps: [lantern, harbour],
    characters: Object.values(chars),
    places: Object.values(place),
  },
};

/** The first day: nothing yet. */
export const emptyView: SideView = {
  ...sampleView,
  stories: [],
  arcs: [],
  filters: { placements: [], sources: [], camps: [], characters: [], places: [] },
};
