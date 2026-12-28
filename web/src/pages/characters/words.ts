import type { NamesWords } from "../names/words";

export const characterWords: NamesWords = {
  kind: "character",
  page: "Characters",
  path: "/characters",
  places: false,
  one: "character",
  many: "characters",
  search: "Search characters",
  noMatch: "No characters match",
  failed: "Couldn't load your characters",
  nobody: {
    title: "Nobody yet",
    words: "Characters appear here as you finish volumes. You can also add someone yourself.",
  },
  add: "Add character",
  addTitle: "Add a character",
  first: "First met in",
  merge: "Merge with someone",
  mergeTitle: (name) => `Merge ${name} with someone`,
  who: "Who are they really?",
  noneHidden: "Nobody is hidden. You can hide someone from the three dots in their panel.",
  filter: (id) => ({ character: id }),
  opening: { gap: 240, last: 1800, end: 2700 },
};
