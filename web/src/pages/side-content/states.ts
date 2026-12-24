import type { SceneKey } from "../../scenes/scenes";
import type { ListSearch } from "./filter";

// The preview's sample states (phase 31; they go with the sample in phase 32). Small, so the
// route can check the address without loading the page.

export const sampleStates = [
  ["normal", "Normal", {}],
  ["loading", "Loading", {}],
  ["filtered", "Filtered", { status: "completed", camp: "lantern" }],
  ["nomatch", "No matches", { q: "zzz", status: "completed" }],
  ["empty", "First day", {}],
  ["error", "Couldn't load", {}],
  ["offline", "Offline", {}],
  ["scrolled", "Long list, scrolled", {}],
  ["back", "Back from a story", { status: "completed", camp: "lantern" }],
  ["more", "More filters open", { camp: "lantern" }],
  ["peek", "Story peek", {}],
  ["covers", "Covers", { view: "covers" }],
  ["compact", "Compact", { view: "compact" }],
  ["sorted", "Sorted by score", { sort: "score-desc" }],
] as const satisfies readonly (readonly [string, string, ListSearch])[];

export type SampleState = (typeof sampleStates)[number][0];

export interface SideSearch extends ListSearch {
  state?: Exclude<SampleState, "normal">;
  scene?: Exclude<SceneKey, "summer-evening">;
}

export function sampleStateFrom(value: unknown): SideSearch["state"] {
  const found = sampleStates.find(([id]) => id === value)?.[0];
  return found === "normal" ? undefined : found;
}
