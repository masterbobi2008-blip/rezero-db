import type { Schemas } from "../../api/client";

// What the Story page draws (phase 33, Bobi's picks in docs/design/story-page-picks.md). Every
// word and number is ready to show: the page works nothing out. The contract's `StoryView` doesn't
// send these words yet, so phase 34 adds them there (additively) and this file becomes its shapes.

export type Status = Schemas["StoryStatus"];
export type Score = Schemas["Score"];

/** A bar on the rating's shared −3 to +5 scale, in percent of its width. */
export interface Span {
  start: number;
  length: number;
}

export interface ComponentRow {
  code: string;
  name: string;
  /** "0 to 5", "−3 to +1". */
  range: string;
  /** The written value; "–" when missing. */
  value: string;
  /** Where the range and the value's bar sit; no bar when the value is missing. */
  rangeSpan: Span;
  bar?: Span & { below: boolean };
}

export interface OtherVersion {
  code: string;
  tag: "Archived" | "Draft";
  /** "Shift ▲ 0.48", and how a screen reader says it: "Shift up 0.48". */
  shift: string;
  shiftSaid: string;
  score: Score;
  /** "Psychology 2.6 · Lore 1.5 · Delivery 0.5". */
  values: string;
}

export interface Rating {
  /** "v3 · Sidecontent Rating Index v3". */
  version: string;
  /** The three that make the Yield, then Craft. */
  parts: ComponentRow[];
  craft: ComponentRow;
  yield?: string;
  /** Only when the score is capped: "10.43". */
  uncapped?: string;
  /** Missing while a component is missing: then `noScore` says which. */
  total?: { score: Score; worthIt: string; capped?: string };
  noScore?: string;
  ratedOn: string;
}

export type PartState = "finished" | "current" | "open";

export interface Part {
  /** "Chapter 2", "Prologue". */
  name: string;
  /** "2", for a ribbon too narrow for names; empty for a prologue. */
  short: string;
  title?: string;
  /** "53–101", "from 4"; missing when the start page is. */
  pages?: string;
  /** "finished 14 Dec 2026". */
  finished?: string;
  state: PartState;
  /** This part's problem, said under its row. */
  problem?: string;
  needsStart?: boolean;
}

export interface LeadPart {
  name: string;
  title?: string;
  /** "1 of 4 · pages 4–52", "7 of 49 pages", "42 pages to its end". */
  place: string;
  done: string;
  left: string;
  /** The share done, 0 to 1. */
  fill: number;
}

export interface Chapters {
  state: "empty" | "pages_to_fill" | "problems" | "complete";
  lead?: LeadPart;
  parts: Part[];
}

export interface RibbonPiece {
  /** Its width: the chapter's page count. */
  pages: number;
  /** The share done, 0 to 1. */
  fill: number;
  name?: string;
  short?: string;
  current?: boolean;
}

export type SessionEntry =
  | {
      kind: "session";
      id: string;
      date: string;
      day: string;
      range: string;
      count: string;
      chapters?: string;
      tags: string[];
    }
  /** "2 days not read", between two sessions. */
  | { kind: "gap"; id: string; words: string };

export interface Reading {
  /** "10 / 197 pages"; missing when nothing has been read. */
  pages?: string;
  /** "In the queue · #4"; missing when not queued. */
  queue?: string;
  ribbon: RibbonPiece[];
  /** "42 pages to the end of Chapter 1". */
  ribbonLine?: string;
  /** Label and value: "Read day", "167 · 14 Dec 2026". */
  numbers: [string, string][];
  tracksChapters: boolean;
  /** Newest first. */
  sessions: SessionEntry[];
  sessionCount: string;
  /** The entries shown before "Show older sessions" (the latest five and their gaps). */
  firstShown: number;
}

export interface Person {
  id: string;
  name: string;
  /** "Vol. 1", "Side stories", "—". */
  seen: string;
}

export interface Cover {
  kind: "coming" | "hidden" | "none" | "shown";
  /** "It is the cover of Lanternbook 1, used by 1 story." */
  shared?: string;
}

export interface StoryFile {
  id: string;
  name: string;
  size: string;
  /** "Added 6 Dec 2026". */
  added: string;
  kind: "file" | "image";
  missing?: boolean;
}

export interface Blocker {
  kind: "sessions" | "queue" | "files";
  words: string;
}

export interface Story {
  id: string;
  title: string;
  status: Status;
  /** "Side story · Arc 3 · after Volume 6 · Camp Harbour". */
  detail: string;
  score?: Score;
  /** "10.43 uncapped", only when capped. */
  uncapped?: string;
  toConfirm: boolean;
  reading: Reading;
  chapters?: Chapters;
  rating?: Rating;
  others: OtherVersion[];
  ratingNote?: string;
  focusNote?: string;
  cover: Cover;
  /** Label and value; a missing fact is left out. */
  facts: [string, string][];
  main: Person[];
  supporting: Person[];
  places: { id: string; name: string }[];
  notes: string[];
  files: StoryFile[];
  /** Why the story can't be deleted; empty when it can. */
  blockers: Blocker[];
  /** "You can’t delete this story. It has 3 logged sessions, …". */
  blockedWords?: string;
}
