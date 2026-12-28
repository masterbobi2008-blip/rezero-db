import type { NamesWords } from "../names/words";

export const placeWords: NamesWords = {
  kind: "location",
  page: "Locations",
  path: "/locations",
  places: true,
  one: "place",
  many: "places",
  search: "Search places",
  noMatch: "No places match",
  failed: "Couldn't load your places",
  nobody: {
    title: "Nowhere yet",
    words: "Places appear here as you finish volumes. You can also add one yourself.",
  },
  add: "Add place",
  addTitle: "Add a place",
  first: "First seen in",
  merge: "Merge with another place",
  mergeTitle: (name) => `Merge ${name} with another place`,
  who: "Which place is it really?",
  noneHidden: "No place is hidden. You can hide one from the three dots in its panel.",
  filter: (id) => ({ place: id }),
  opening: { gap: 150, last: 1000, end: 1700 },
};
