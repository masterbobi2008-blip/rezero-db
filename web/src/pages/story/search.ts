import { defaultScene, sceneFrom, type SceneKey } from "../../scenes/scenes";
import type { TabKey } from "./StoryPage";

// What the story's address holds. It is read by the route itself, so it stays apart from the
// page: that loads only when a story is opened (the speed budget, phase 29).

export interface StorySearch {
  tab?: Exclude<TabKey, "reading">;
  scene?: Exclude<SceneKey, "summer-evening">;
}

export function readStorySearch(search: Record<string, unknown>): StorySearch {
  const scene = sceneFrom(search.scene);
  return {
    tab: search.tab === "rating" || search.tab === "about" ? search.tab : undefined,
    scene: scene === defaultScene ? undefined : scene,
  };
}
