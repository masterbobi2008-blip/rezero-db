import type { Schemas } from "../../api/client";
import type { Check, Editor, Part } from "./model";

// Made-up answers for the chapter map editor's tests (phase 47): the prototype's volume with six
// parts, as the server would send them at a few moments. Nothing here is from a real book.

const titles = [
  "Low Tide",
  "The Harbour Gate",
  "Three Lanterns",
  "A Bargain in the Rain",
  "The Long Crossing",
  "Morning Bells",
];
const names = ["Prologue", "Chapter 1", "Chapter 2", "Chapter 3", "Chapter 4", "Epilogue"];

const partsWith = (starts: readonly string[]): Part[] =>
  titles.map((title, i) => ({
    id: `part-${String(i)}`,
    kind: i === 0 ? "prologue" : i === 5 ? "epilogue" : "chapter",
    ...(i > 0 && i < 5 ? { number: String(i) } : {}),
    title,
    start: starts[i] ?? "",
  }));

const next: Check["next"] = { at: 5, part: { kind: "chapter", number: "5", start: "" } };

export const nothingTyped: Check = {
  count: "0 of 6 start pages filled in",
  short: "0 of 6",
  rows: names.map((name) => ({ name, bar: "0" })),
  canSave: true,
  leaving: "Your changes to the parts will be lost.",
  next,
};

const lengths: [string, string][] = [
  ["12 pages", "0.1935"],
  ["52 pages", "0.8387"],
  ["54 pages", "0.871"],
  ["58 pages", "0.9355"],
  ["62 pages", "1"],
  ["18 pages", "0.2903"],
];

export const allTyped: Check = {
  ...nothingTyped,
  count: "6 of 6 start pages filled in",
  short: "6 of 6",
  rows: names.map((name, i) => ({ name, pages: lengths[i]?.[0], bar: lengths[i]?.[1] ?? "0" })),
  leaving: "You typed 6 start pages. They will be lost.",
};

export const twoProblems: Check = {
  ...allTyped,
  canSave: false,
  toFix: "Fix 2 problems to save",
  rows: allTyped.rows.map((row, i) =>
    i === 2
      ? {
          name: row.name,
          bar: "0",
          problem:
            "Chapter 2 starts on page 11, but Chapter 1 starts on page 13. Change one of them.",
        }
      : i === 5
        ? {
            name: row.name,
            bar: "0",
            problem:
              "The Epilogue starts on page 266, but the last page is 256. Type a smaller page.",
          }
        : row,
  ),
};

export const volumeEditor: Editor = {
  title: "Chapters of Volume 6",
  back: "Volume 6",
  bookLink: "Change these on Volume 6",
  firstTextPage: "1",
  lastPage: "256",
  version: "v1",
  parts: partsWith([]),
  check: nothingTyped,
};

export const filledEditor: Editor = {
  ...volumeEditor,
  parts: partsWith(["1", "13", "65", "119", "177", "239"]),
  check: allTyped,
};

const bookParts = (n: number): Part[] => [
  { kind: "prologue", start: "" },
  ...Array.from({ length: n }, (_, i): Part => ({
    kind: "chapter",
    number: String(i + 1),
    start: "",
  })),
];

export const storyEditor: Editor = {
  ...volumeEditor,
  title: "Chapters of The Lantern Keeper's Long Night",
  back: "Story",
  bookLink: "Change these on the story",
  lastPage: "197",
  parts: bookParts(3),
  check: {
    ...nothingTyped,
    count: "0 of 4 start pages filled in",
    short: "0 of 4",
    rows: names.slice(0, 4).map((name) => ({ name, bar: "0" })),
    next: { at: 4, part: { kind: "chapter", number: "4", start: "" } },
  },
  story: {
    track: false,
    books: [
      {
        id: "book-1",
        name: "The Lantern Keeper's Long Night",
        words: "Prologue and 3 chapters",
        matches: true,
        used: true,
        said: "Parts from The Lantern Keeper's Long Night",
        parts: bookParts(3),
      },
      {
        id: "book-2",
        name: "The Glass Orchard",
        words: "Prologue and 4 chapters",
        matches: false,
        used: false,
        said: "Parts from The Glass Orchard",
        parts: bookParts(4),
      },
    ],
  },
};

export const differences: Schemas["ChapterDifference"][] = [
  { part: "Chapter 4", yours: "177", other: "179" },
  { part: "Epilogue", yours: "239", other: "241" },
];
