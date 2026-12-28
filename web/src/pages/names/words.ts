import type { Schemas } from "../../api/client";

// What a page of names says in words of its own (phase 54 for Characters, 56 for Locations). The
// rest, and every number, is the same on both or comes from the server.

export interface NamesWords {
  kind: Schemas["NameKind"];
  /** The page's name, for its hidden heading while it loads. */
  page: string;
  path: "/characters";
  one: string;
  many: string;
  search: string;
  noMatch: string;
  failed: string;
  /** The page before anyone is on it. */
  nobody: { title: string; words: string };
  add: string;
  addTitle: string;
  first: string;
  merge: string;
  mergeTitle: (name: string) => string;
  /** The field that asks for the other one of a merge. */
  who: string;
  noneHidden: string;
  /** The first opening of a visit: how long between two volumes, and when the last one starts. */
  opening: { gap: number; last: number };
}
