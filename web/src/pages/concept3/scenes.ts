import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { HomeView } from "../../api/client";
import { sampleFrom, type SampleKey, type SampleSearch } from "../concepts/sample";

// The twelve scenes of design concept 3 (phase 16): four seasons, each with its
// own place, and a time of day in each. Every scene is its own module, loaded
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

export const seasons: readonly { key: Season; label: string }[] = [
  { key: "spring", label: "Spring" },
  { key: "summer", label: "Summer" },
  { key: "autumn", label: "Autumn" },
  { key: "winter", label: "Winter" },
];

export interface SceneInfo {
  season: Season;
  /** What the picker says: the time of day. */
  label: string;
  /** What the caption under the scene says it shows. */
  caption: string;
  /** Which greeting the time of day gives (Home's own words, `pages/Home.tsx`). */
  greeting: HomeView["greeting"];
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
    label: "Morning",
    caption: "an orchard in blossom",
    greeting: "morning",
    ink: "dark",
    sky: "#9fc3dc",
    focal: 0.5,
    Scene: lazy(() => import("./scenes/SpringMorning")),
  },
  "spring-day": {
    season: "spring",
    label: "Day",
    caption: "a meltwater waterfall",
    greeting: "afternoon",
    ink: "dark",
    sky: "#6fb0e0",
    focal: 0.55,
    Scene: lazy(() => import("./scenes/SpringDay")),
  },
  "spring-evening": {
    season: "spring",
    label: "Evening",
    caption: "rain clearing over the fields",
    greeting: "evening",
    ink: "light",
    sky: "#3b4780",
    focal: 0.5,
    Scene: lazy(() => import("./scenes/SpringEvening")),
  },
  "summer-morning": {
    season: "summer",
    label: "Morning",
    caption: "mist on the river",
    greeting: "morning",
    ink: "dark",
    sky: "#7f99be",
    focal: 0.6,
    Scene: lazy(() => import("./scenes/SummerMorning")),
  },
  "summer-day": {
    season: "summer",
    label: "Day",
    caption: "the full valley",
    greeting: "afternoon",
    ink: "dark",
    sky: "#3f8fd2",
    focal: 0.5,
    Scene: lazy(() => import("./scenes/SummerDay")),
  },
  "summer-evening": {
    season: "summer",
    label: "Evening",
    caption: "fireflies at the riverbank",
    greeting: "evening",
    ink: "light",
    sky: "#1d2147",
    focal: 0.5,
    Scene: lazy(() => import("./scenes/SummerEvening")),
  },
  "autumn-morning": {
    season: "autumn",
    label: "Morning",
    caption: "a foggy beech forest",
    greeting: "morning",
    ink: "dark",
    sky: "#e1d9c8",
    focal: 0.65,
    Scene: lazy(() => import("./scenes/AutumnMorning")),
  },
  "autumn-day": {
    season: "autumn",
    label: "Day",
    caption: "a mountain lake in full colour",
    greeting: "afternoon",
    ink: "dark",
    sky: "#4d94cf",
    focal: 0.5,
    Scene: lazy(() => import("./scenes/AutumnDay")),
  },
  "autumn-evening": {
    season: "autumn",
    label: "Evening",
    caption: "a harvest moon over the vineyards",
    greeting: "evening",
    ink: "light",
    sky: "#1d1430",
    focal: 0.62,
    Scene: lazy(() => import("./scenes/AutumnEvening")),
  },
  "winter-morning": {
    season: "winter",
    label: "Morning",
    caption: "first snow on the pines",
    greeting: "morning",
    ink: "dark",
    sky: "#b6c6e2",
    focal: 0.5,
    Scene: lazy(() => import("./scenes/WinterMorning")),
  },
  "winter-day": {
    season: "winter",
    label: "Day",
    caption: "light snow over a frozen river",
    greeting: "afternoon",
    ink: "dark",
    sky: "#8db4dc",
    focal: 0.5,
    Scene: lazy(() => import("./scenes/WinterDay")),
  },
  "winter-night": {
    season: "winter",
    label: "Night",
    caption: "under the northern stars",
    greeting: "late",
    ink: "light",
    sky: "#030814",
    focal: 0.57,
    Scene: lazy(() => import("./scenes/WinterNight")),
  },
};

/** The scene shown when the address names none (Bobi, 13 Dec 2026). */
export const defaultScene = "summer-evening" satisfies SceneKey;

/** An address's `?scene=` value: anything unknown means the default scene. */
export function sceneFrom(value: unknown): SceneKey {
  return sceneKeys.find((key) => key === value) ?? defaultScene;
}

/** The page's address search: the sample and the scene; the defaults leave it clean. */
export interface SpiritSearch extends SampleSearch {
  scene: Exclude<SceneKey, "summer-evening"> | undefined;
}

export function spiritSearch(sample: SampleKey, scene: SceneKey): SpiritSearch {
  return {
    sample: sample === "mid" ? undefined : sample,
    scene: scene === defaultScene ? undefined : scene,
  };
}

/** A route's `validateSearch`: whatever is in the address becomes a known sample and scene. */
export function validateSpiritSearch(search: Record<string, unknown>): SpiritSearch {
  return spiritSearch(sampleFrom(search.sample), sceneFrom(search.scene));
}

/** What the picker says for a scene: its season and its time of day. */
export function sceneName(key: SceneKey): string {
  const info = scenes[key];
  const season = seasons.find((s) => s.key === info.season)?.label ?? "";
  return `${season} ${info.label.toLowerCase()}`;
}
