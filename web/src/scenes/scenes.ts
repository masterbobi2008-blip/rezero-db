import { lazy, type ComponentType, type LazyExoticComponent } from "react";

// The twelve scenes (design concept 3, phases 16 and 16.1; shown by Home, Log reading and the
// Daily Log): four seasons, each with its own place, and a time of day in each. Every scene is its own module, loaded
// only when it is shown (`lazy`), so the page carries one painting at a time.
// All of them are pure nature: nothing from the story, no photo, no official art.

export const sceneKeys = [
  "spring-morning",
  "spring-day",
  "spring-evening",
  "summer-morning",
  "summer-day",
  "summer-evening",
  "autumn-morning",
  "autumn-day",
  "autumn-evening",
  "winter-morning",
  "winter-day",
  "winter-night",
] as const;

export type SceneKey = (typeof sceneKeys)[number];

export type Season = "spring" | "summer" | "autumn" | "winter";

export interface SceneInfo {
  season: Season;
  /** The writing over the scene: light on dark skies, dark on bright ones. */
  ink: "light" | "dark";
  /** The sky's top colour: what shows for the moment the scene loads. */
  sky: string;
  /** Where the scene's subject sits across its width (0 left, 1 right): the
   * phone shows a narrow slice of the painting around it. */
  focal: number;
  Scene: LazyExoticComponent<ComponentType>;
}

export const scenes: Record<SceneKey, SceneInfo> = {
  "spring-morning": {
    season: "spring",
    ink: "dark",
    sky: "#9fc3dc",
    focal: 0.5,
    Scene: lazy(() => import("./paintings/SpringMorning")),
  },
  "spring-day": {
    season: "spring",
    ink: "dark",
    sky: "#6fb0e0",
    focal: 0.55,
    Scene: lazy(() => import("./paintings/SpringDay")),
  },
  "spring-evening": {
    season: "spring",
    ink: "light",
    sky: "#3b4780",
    focal: 0.5,
    Scene: lazy(() => import("./paintings/SpringEvening")),
  },
  "summer-morning": {
    season: "summer",
    ink: "dark",
    sky: "#7f99be",
    focal: 0.6,
    Scene: lazy(() => import("./paintings/SummerMorning")),
  },
  "summer-day": {
    season: "summer",
    ink: "dark",
    sky: "#3f8fd2",
    focal: 0.5,
    Scene: lazy(() => import("./paintings/SummerDay")),
  },
  "summer-evening": {
    season: "summer",
    ink: "light",
    sky: "#1d2147",
    focal: 0.5,
    Scene: lazy(() => import("./paintings/SummerEvening")),
  },
  "autumn-morning": {
    season: "autumn",
    ink: "dark",
    sky: "#e1d9c8",
    focal: 0.65,
    Scene: lazy(() => import("./paintings/AutumnMorning")),
  },
  "autumn-day": {
    season: "autumn",
    ink: "dark",
    sky: "#4d94cf",
    focal: 0.5,
    Scene: lazy(() => import("./paintings/AutumnDay")),
  },
  "autumn-evening": {
    season: "autumn",
    ink: "light",
    sky: "#1d1430",
    focal: 0.62,
    Scene: lazy(() => import("./paintings/AutumnEvening")),
  },
  "winter-morning": {
    season: "winter",
    ink: "dark",
    sky: "#b6c6e2",
    focal: 0.5,
    Scene: lazy(() => import("./paintings/WinterMorning")),
  },
  "winter-day": {
    season: "winter",
    ink: "dark",
    sky: "#8db4dc",
    focal: 0.5,
    Scene: lazy(() => import("./paintings/WinterDay")),
  },
  "winter-night": {
    season: "winter",
    ink: "light",
    sky: "#030814",
    focal: 0.57,
    Scene: lazy(() => import("./paintings/WinterNight")),
  },
};

/** The scene shown when the address names none (Bobi, 13 Dec 2026). */
export const defaultScene = "summer-evening" satisfies SceneKey;

/** An address's `?scene=` value: anything unknown means the default scene. */
export function sceneFrom(value: unknown): SceneKey {
  return sceneKeys.find((key) => key === value) ?? defaultScene;
}

/** The address's `?scene=`, for a route that takes nothing else (the default is left out). */
export function readSceneSearch(search: Record<string, unknown>): { scene?: SceneKey } {
  const scene = sceneFrom(search.scene);
  return { scene: scene === defaultScene ? undefined : scene };
}
