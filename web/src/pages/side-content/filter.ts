import type { SceneKey } from "../../scenes/scenes";
import { statusOrder, type Status, type Story } from "./model";

// Filtering, counting and sorting the list the page was given (phase 31). It only matches,
// counts rows and orders them: no score is worked out here (averages, bands and words come
// with the data). The page counts the rows it holds (phase 32, Bobi's pick 9B).

export type SortKey = "arc" | "name" | "score" | "status" | "pages" | "placement" | "camp";
export type SortDir = "asc" | "desc";
export type ViewKey = "comfortable" | "compact" | "covers";

export const sortKeys: readonly SortKey[] = [
  "arc",
  "name",
  "score",
  "status",
  "pages",
  "placement",
  "camp",
];

export const sortWords: Record<SortKey, string> = {
  arc: "Arc order",
  name: "Name",
  score: "Score",
  status: "Status",
  pages: "Pages",
  placement: "Placement",
  camp: "Camp",
};

/** A sort that counts up and down (the others go A to Z). */
export function isNumeric(key: SortKey): boolean {
  return key === "score" || key === "pages" || key === "placement";
}

/** The direction a new sort starts in: the biggest score and page count first. */
export function firstDir(key: SortKey): SortDir {
  return key === "score" || key === "pages" ? "desc" : "asc";
}

export interface Filters {
  q: string;
  statuses: Status[];
  /** 0 = All. */
  arc: number;
  /** "1".."6" or "none". */
  placements: string[];
  sources: string[];
  /** Camp ids, or "none". */
  camps: string[];
  characters: string[];
  /** Score bands "1".."7", or "un" for unscored. */
  bands: string[];
  place: string;
  confirm: boolean;
}

export const noFilters: Filters = {
  q: "",
  statuses: [],
  arc: 0,
  placements: [],
  sources: [],
  camps: [],
  characters: [],
  bands: [],
  place: "",
  confirm: false,
};

/** What the address holds. Everything is optional; the defaults are left out. */
export interface ListSearch {
  q?: string | number;
  status?: string;
  arc?: number;
  placement?: string | number;
  source?: string;
  camp?: string;
  character?: string;
  score?: string | number;
  place?: string;
  confirm?: number;
  sort?: string;
  view?: string;
  together?: number;
}

/** The address's search part: the list's own words, and the scene until the clock phase. */
export interface SideSearch extends ListSearch {
  scene?: Exclude<SceneKey, "summer-evening">;
}

const list = (value: unknown): string[] => {
  if (typeof value === "number") return [String(value)];
  if (typeof value !== "string" || value === "") return [];
  return value.split(",").filter((v) => v !== "");
};

/** The address read into filters. Anything unknown or malformed is dropped. */
export function readSearch(search: Record<string, unknown>): ListSearch {
  const out: ListSearch = {};
  const text = (key: "q" | "placement" | "score") => {
    const v = search[key];
    if ((typeof v === "string" && v !== "") || typeof v === "number") out[key] = v;
  };
  const words = (key: "status" | "source" | "camp" | "character" | "place" | "sort" | "view") => {
    const v = search[key];
    if (typeof v === "string" && v !== "") out[key] = v;
  };
  text("q");
  text("placement");
  text("score");
  words("status");
  words("source");
  words("camp");
  words("character");
  words("place");
  words("sort");
  words("view");
  if (typeof search.arc === "number" && Number.isInteger(search.arc) && search.arc > 0) {
    out.arc = search.arc;
  }
  if (search.confirm === 1) out.confirm = 1;
  if (search.together === 0 || search.together === 1) out.together = search.together;
  return out;
}

export function filtersFrom(search: ListSearch): Filters {
  return {
    q: search.q === undefined ? "" : String(search.q),
    statuses: list(search.status).filter((s): s is Status =>
      (statusOrder as readonly string[]).includes(s),
    ),
    arc: search.arc ?? 0,
    placements: list(search.placement),
    sources: list(search.source),
    camps: list(search.camp),
    characters: list(search.character),
    bands: list(search.score),
    place: search.place ?? "",
    confirm: search.confirm === 1,
  };
}

/** A text value as the address keeps it (a bare number stays a number, so it isn't quoted). */
const value = (s: string): string | number => (/^[1-9]\d{0,8}$/.test(s) ? Number(s) : s);
const joined = (values: readonly string[]) =>
  values.length === 0 ? undefined : value(values.join(","));

/** The filters as the address's parts; an unset one is `undefined`, so it leaves the address. */
export function searchFrom(f: Filters): ListSearch {
  return {
    q: f.q === "" ? undefined : value(f.q),
    status: f.statuses.length === 0 ? undefined : f.statuses.join(","),
    arc: f.arc === 0 ? undefined : f.arc,
    placement: joined(f.placements),
    source: f.sources.length === 0 ? undefined : f.sources.join(","),
    camp: f.camps.length === 0 ? undefined : f.camps.join(","),
    character: f.characters.length === 0 ? undefined : f.characters.join(","),
    score: joined(f.bands),
    place: f.place === "" ? undefined : f.place,
    confirm: f.confirm ? 1 : undefined,
  };
}

export function sortFrom(text: string | undefined): { key: SortKey; dir: SortDir } {
  const [key = "", dir = ""] = (text ?? "").split("-");
  const found = sortKeys.find((k) => k === key);
  if (found === undefined || found === "arc") return { key: "arc", dir: "asc" };
  return { key: found, dir: dir === "asc" || dir === "desc" ? dir : firstDir(found) };
}

export function sortText(key: SortKey, dir: SortDir): string | undefined {
  return key === "arc" ? undefined : `${key}-${dir}`;
}

/**
 * The words a search looks for (03, "Search"): case, apostrophes and word order don't matter. The
 * server's search text is made the same way.
 */
export const searchWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/['’‘ʼ]/g, "")
    .split(/\s+/)
    .filter((w) => w !== "");

/** Whether a story passes every filter, except the one named (to count what picking it would give). */
export function matches(story: Story, f: Filters, except?: "status" | "arc"): boolean {
  if (except !== "status" && f.statuses.length > 0 && !f.statuses.includes(story.status)) {
    return false;
  }
  if (except !== "arc" && f.arc !== 0 && story.arc.number !== f.arc) return false;
  if (!searchWords(f.q).every((w) => story.searchText.includes(w))) return false;
  const placement = story.placement === undefined ? "none" : String(story.placement);
  if (f.placements.length > 0 && !f.placements.includes(placement)) return false;
  if (f.sources.length > 0 && !f.sources.includes(story.source?.type ?? "")) return false;
  if (f.camps.length > 0 && !f.camps.includes(story.camp?.id ?? "none")) return false;
  // Main or supporting, as gen 1 did (Bobi's pick, phase 32).
  if (f.characters.length > 0 && !story.characterIds.some((id) => f.characters.includes(id))) {
    return false;
  }
  if (f.bands.length > 0) {
    const band = story.score === undefined ? "un" : String(story.score.score.band.number);
    if (!f.bands.includes(band)) return false;
  }
  if (f.place !== "" && !story.places.some((p) => p.id === f.place)) return false;
  if (f.confirm && !story.toConfirm) return false;
  return true;
}

/** How many values are chosen in More filters (two camps count 2). */
export function moreCount(f: Filters): number {
  return (
    f.placements.length +
    f.sources.length +
    f.camps.length +
    f.characters.length +
    f.bands.length +
    (f.place === "" ? 0 : 1) +
    (f.confirm ? 1 : 0)
  );
}

/** Whether "Clear all" has anything to clear (status, search, arc tab and More filters). */
export function isFiltered(f: Filters): boolean {
  return f.q.trim() !== "" || f.statuses.length > 0 || f.arc !== 0 || moreCount(f) > 0;
}

/** The value a row is ordered by; undefined sorts last whatever the direction. */
function sortValue(story: Story, key: SortKey): string | number | undefined {
  switch (key) {
    case "name":
      return story.title;
    case "score":
      // For ordering only: the number on screen is the server's `shown`.
      return story.score === undefined ? undefined : Number(story.score.score.exact);
    case "status":
      return statusOrder.indexOf(story.status);
    case "pages":
      return story.pages;
    case "placement":
      return story.placement;
    case "camp":
      return story.camp?.name;
    case "arc":
      return undefined;
  }
}

/** The rows in the chosen order; ties and unsorted keep the order they came in (arc order). */
export function sorted(rows: readonly Story[], key: SortKey, dir: SortDir): Story[] {
  if (key === "arc") return [...rows];
  const sign = dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = sortValue(a, key);
    const y = sortValue(b, key);
    if (x === undefined || y === undefined) {
      return x === y ? 0 : x === undefined ? 1 : -1;
    }
    let order = typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
    // Scores that show the same 10.00 are ordered by their uncapped value (03).
    if (order === 0 && key === "score") {
      order = Number(a.score?.uncapped.exact) - Number(b.score?.uncapped.exact);
    }
    return order * sign;
  });
}
