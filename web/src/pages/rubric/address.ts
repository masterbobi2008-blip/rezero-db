import type { SceneKey } from "../../scenes/scenes";

// What Rubric's address holds (docs/design/rubric-picks.md, "The address"): which of the three
// shows and what is open in it. Everything is optional; the defaults are left out.

export type Show = "rules" | "scoring" | "versions";

export interface RubricSearch {
  show?: Exclude<Show, "rules">;
  /** The story in the formula, by its ID; none is "In words". */
  story?: string;
  /** The open part, by its code. */
  part?: string;
  /** The open part's fields. */
  edit?: "yes";
  more?: "open";
  scene?: Exclude<SceneKey, "summer-evening">;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value) ? value : undefined;

/** The address read; anything unknown or malformed is dropped. */
export function readRubric(search: Record<string, unknown>): Omit<RubricSearch, "scene"> {
  const { show, story, part, edit, more } = search;
  return {
    show: show === "scoring" || show === "versions" ? show : undefined,
    story: text(story),
    part: text(part),
    edit: edit === "yes" && text(part) !== undefined ? "yes" : undefined,
    more: more === "open" ? "open" : undefined,
  };
}

/** A step is one the Back button undoes; the rest replaces the address. */
export type Change = (next: Partial<RubricSearch>, step?: boolean) => void;

// The story chosen last, on this device: the next "With a story" starts with it.
const key = "rezero.rubric.story";

export function lastStory(): string | undefined {
  try {
    return window.localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined; // storage blocked: the story rated last
  }
}

export function rememberStory(id: string): void {
  try {
    window.localStorage.setItem(key, id);
  } catch {
    // storage blocked: the story rated last
  }
}
