// What the token page keeps in its address: `/dev/tokens?theme=light&scene=winter-night`.
// "auto" (no data-theme) is the default: what the app shows by itself, which
// follows the device between Dark and Light.
import { defaultScene, scenes, themeNames, type ThemeName } from "./tokens";

export type ThemeChoice = ThemeName | "auto";
export const themeChoices: readonly ThemeChoice[] = ["auto", ...themeNames];

export interface TokensSearch {
  theme: ThemeChoice;
  scene: string;
}

export function themeFrom(value: unknown): ThemeChoice {
  return themeChoices.find((t) => t === value) ?? "auto";
}

export function sceneFrom(value: unknown): string {
  return scenes.find((s) => s.name === value)?.name ?? defaultScene;
}

export function validateTokensSearch(search: Record<string, unknown>): TokensSearch {
  return { theme: themeFrom(search.theme), scene: sceneFrom(search.scene) };
}

/** What the pickers say. */
export const themeLabels: Record<ThemeChoice, string> = {
  auto: "Automatic (follows the device)",
  dark: "Dark",
  light: "Light",
  contrast: "High contrast",
  mono: "Black and white",
};

/** "summer-evening" → "Summer evening". */
export function sceneLabel(name: string): string {
  const [season = "", time = ""] = name.split("-");
  return `${season.charAt(0).toUpperCase()}${season.slice(1)} ${time}`;
}
