import { defaultScene, sceneFrom, type SceneKey } from "../../scenes/scenes";
import type { TabKey } from "./StoryPage";

// What the story's address holds. It is read by the route itself, so it stays apart from the
// page and the sample: they load only when a story is opened (the speed budget, phase 29).

// The preview's "Sample states" (phase 33): one for each state in the picks' table.
export const sampleStates = [
  "reading",
  "completed",
  "never-read",
  "rated-not-read",
  "long-title",
  "thirty-sessions",
  "all-titles",
  "pages-to-fill",
  "chapter-problem",
  "no-chapters",
  "partly-rated",
  "not-rated",
  "twenty-people",
  "long-note",
  "with-cover",
  "three-files",
  "confirm-fails",
  "loading",
  "offline",
  "no-copy",
  "not-found",
  "failed",
] as const;

export type SampleState = (typeof sampleStates)[number];

export function sampleStateFrom(value: unknown): SampleState {
  return sampleStates.find((s) => s === value) ?? "reading";
}

export interface StorySearch {
  state?: Exclude<SampleState, "reading">;
  tab?: Exclude<TabKey, "reading">;
  scene?: Exclude<SceneKey, "summer-evening">;
}

export function readStorySearch(search: Record<string, unknown>): StorySearch {
  const state = sampleStateFrom(search.state);
  const scene = sceneFrom(search.scene);
  return {
    state: state === "reading" ? undefined : state,
    tab: search.tab === "rating" || search.tab === "about" ? search.tab : undefined,
    scene: scene === defaultScene ? undefined : scene,
  };
}
