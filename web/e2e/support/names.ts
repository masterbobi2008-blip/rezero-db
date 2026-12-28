// Characters as the made-up data can't show it (phase 54): the real size, day 1, a merge. The unit
// tests' made-up answers stand in for the API's.
export * as made from "../../src/pages/names/fixture.ts";

export const charactersView = "**/api/v1/views/characters";
export const locationsView = "**/api/v1/views/locations";
export const mergePreview = "**/api/v1/previews/name-merge";

export const aMerge = {
  from: { id: "alder-wrenn", stamp: "a", name: "Alder Wrenn", words: "1 story" },
  into: { id: "alder", stamp: "b", name: "Alder", words: "48 stories" },
  name: "Alder",
  words: "49 stories",
  also: ["Alder Wren", "Alder Wrenn"],
  button: "Merge into Alder",
};
