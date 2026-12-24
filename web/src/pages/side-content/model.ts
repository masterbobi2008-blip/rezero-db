import type { Schemas } from "../../api/client";

// What the Side content list shows (phase 31). `StoryRow`, `ArcBanner` and the status list are
// the contract's own shapes; the fields marked "new" are what Bobi's picks
// (docs/design/side-content-list-picks.md, "What the server sends ready-made") need and the
// contract doesn't send yet. Phase 32 adds them to the contract and deletes these types.

export type Status = Schemas["StoryStatus"];
export type Ref = Schemas["EntityRef"];

/** New: how far a story being read has got, with the words ready. */
export interface ReadingProgress {
  done: number;
  total: number;
  /** "10 / 197", for the Pages cell. */
  cell: string;
  /** "10 of 197 pages", for a card and the peek sheet. */
  words: string;
}

type StoryRow = Schemas["StoryRow"];

export interface Story extends StoryRow {
  /** New: the placeholder's kind ("Cover coming" or "Not reached yet"). */
  coverKind: "coming" | "hidden";
  /** New: set only while the story is being read. */
  progress?: ReadingProgress;
  /** New: where it happens, for the Place filter (met places only). */
  places: Ref[];
  /** New: title, Focus text, characters and their aliases, places and camp, lower-cased. */
  searchText: string;
}

/** New: what the More filters groups offer. */
export interface FilterOptions {
  placements: number[];
  sources: string[];
  camps: Ref[];
  characters: Ref[];
  places: Ref[];
}

export interface SideView {
  rubric: { code: string };
  stories: Story[];
  arcs: Schemas["ArcBanner"][];
  options: FilterOptions;
  /** When this copy was made, for "As of …" offline. */
  madeAt: string;
}

export const statusOrder: readonly Status[] = [
  "upcoming",
  "reading",
  "completed",
  "bypassed",
  "dropped",
];
