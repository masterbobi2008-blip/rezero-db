import type { Schemas } from "../../../api/client";
import type { SceneKey } from "../../../scenes/scenes";

// What a version's address holds (docs/design/rubric-version-picks.md, "The address"): the group
// that shows, the opened story, and the formula with its open part. The defaults are left out.

export type Way = Schemas["RubricChangeWay"];

export interface VersionSearch {
  /** The chosen group; none is the first one with a story in it. */
  show?: Way;
  /** The opened story, by its ID. */
  story?: string;
  formula?: "open";
  /** The open part, by its code. */
  part?: string;
  /** The open part's fields. */
  edit?: "yes";
  scene?: Exclude<SceneKey, "summer-evening">;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value) ? value : undefined;

/** The address read; anything unknown or malformed is dropped. A part shows only in the formula. */
export function readVersion(search: Record<string, unknown>): Omit<VersionSearch, "scene"> {
  const { show, story, formula, edit } = search;
  const open = formula === "open";
  const part = open ? text(search.part) : undefined;
  return {
    show: show === "up" || show === "down" || show === "stayed" ? show : undefined,
    story: text(story),
    formula: open ? "open" : undefined,
    part,
    edit: edit === "yes" && part !== undefined ? "yes" : undefined,
  };
}

/** A step is one the Back button undoes; the rest replaces the address. */
export type Change = (next: Partial<VersionSearch>, step?: boolean) => void;
