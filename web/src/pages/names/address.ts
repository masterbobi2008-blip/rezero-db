import type { Schemas } from "../../api/client";
import type { SceneKey } from "../../scenes/scenes";

// What the address of Characters and Locations holds (docs/design/characters-picks.md, "The
// address"): the search, the order, who is open and which part of their stories. Everything is
// optional and the defaults are left out.

export type Sort = Schemas["NameSort"]["key"];
/** The parts of the switch in an opened name. */
export type Part = Schemas["NameOpened"]["opensOn"];

export interface NamesSearch {
  q?: string;
  sort?: Exclude<Sort, "stories">;
  /** The open one's ID. */
  open?: string;
  stories?: "to-read" | "read" | "all";
  scene?: Exclude<SceneKey, "summer-evening">;
}

/** Changes the address; `step` makes it a step for the Back button. */
export type Change = (next: NamesSearch, step?: boolean) => void;

const partIn = { "to-read": "to_read", read: "read", all: "all" } as const;
const partOut = { to_read: "to-read", read: "read", all: "all" } as const;

export const partOf = (stories: NamesSearch["stories"]): Part | undefined =>
  stories === undefined ? undefined : partIn[stories];
export const inAddress = (part: Part): NonNullable<NamesSearch["stories"]> => partOut[part];

/** The address read; anything unknown or malformed is dropped. */
export function readNames(search: Record<string, unknown>): Omit<NamesSearch, "scene"> {
  const { q, sort, open, stories } = search;
  // The router reads a search of digits as a number.
  const typed = typeof q === "number" ? String(q) : q;
  return {
    q: typeof typed === "string" && typed.trim() !== "" ? typed.slice(0, 200) : undefined,
    sort: sort === "name" || sort === "met" || sort === "average" ? sort : undefined,
    open: typeof open === "string" && open !== "" && open.length <= 64 ? open : undefined,
    stories: stories === "to-read" || stories === "read" || stories === "all" ? stories : undefined,
  };
}
