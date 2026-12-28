import type { Schemas } from "../../api/client";

// What the chapter map editor holds (phase 47, Bobi's picks in docs/design/chapter-editor-picks.md):
// the parts as they are typed, and the server's last word on them. The page never works with a
// page number: lengths, bars, problems and counts all come from `POST /previews/…/chapters`.

export type Editor = Schemas["ChapterEditor"];
export type Kind = Schemas["ChapterKind"];
export type Part = Schemas["ChapterEditorPart"];
export type Typed = Schemas["ChapterTyped"];
export type Check = Schemas["ChapterCheck"];
export type CheckedRow = Schemas["ChapterRow"];
export type Book = Schemas["ChapterBook"];
export type Difference = Schemas["ChapterDifference"];

/** A part on the page. `key` is the page's own, so a new part keeps its place while it moves. */
export interface Row extends Part {
  key: string;
}

/** The server's word on the rows it was asked about, found again by their keys. */
export interface Checked {
  check: Check;
  keys: readonly string[];
  /** What was asked: an answer to anything else says nothing about the page as it is. */
  asked: string;
}

export type SaveState = "idle" | "saving" | "failed";

export const kinds: readonly { id: Kind; label: string }[] = [
  { id: "prologue", label: "Prologue" },
  { id: "chapter", label: "Chapter" },
  { id: "interlude", label: "Interlude" },
  { id: "epilogue", label: "Epilogue" },
  { id: "other", label: "Other" },
];

let made = 0;

/** A key for a part that has no ID yet. */
export function rowOf(part: Part): Row {
  if (part.id !== undefined) return { ...part, key: part.id };
  made += 1;
  return { ...part, key: `new-${String(made)}` };
}

/** A part as it is sent. A name the page never got (`title`, `label`) stays left out: the server keeps it. */
export function typedOf(row: Row): Typed {
  return {
    id: row.id,
    kind: row.kind,
    number: row.kind === "chapter" ? row.number : undefined,
    label: row.kind === "other" ? row.label : undefined,
    title: row.title,
    start: row.start,
  };
}

/** Everything that would be saved, as one text to compare. */
export const bodyOf = (rows: readonly Row[]): string => JSON.stringify(rows.map(typedOf));

/** What a part is called until the server has said it. */
export function nameOf(row: Row): string {
  if (row.kind === "other" && row.label !== undefined && row.label !== "") return row.label;
  const kind = kinds.find((k) => k.id === row.kind)?.label ?? "";
  return row.kind === "chapter" && row.number !== undefined ? `${kind} ${row.number}` : kind;
}

/** Only digits, and at most four of them. */
export const pageText = (typed: string): string => typed.replace(/\D/g, "").slice(0, 4);

export const fieldId = (key: string): string => `ch-page-${key}`;
export const moreId = (key: string): string => `ch-more-${key}`;
export const problemId = (key: string): string => `ch-problem-${key}`;
export const saveId = "ch-save";
export const lineButtonId = "ch-line-button";
