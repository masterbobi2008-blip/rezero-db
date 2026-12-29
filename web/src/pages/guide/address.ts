import type { SceneKey } from "../../scenes/scenes";

// How it's calculated: what its address holds (docs/design/how-its-calculated-picks.md, "The
// address"). The topic is the part after `#`; `from` is the page whose info icon led here.

export interface GuideSearch {
  from?: string;
  scene?: Exclude<SceneKey, "summer-evening">;
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The topic an info icon led to: it lies on its plate until the page is left. */
    guidePlate?: string;
    /** Where the guide was opened in this tab's history, so "Back to …" leads right there. */
    guideOpenedAt?: number;
  }
}

/** The page an info icon stood on: its name for `Back to …`, and its address. */
export interface CameFrom {
  name: string;
  to: string;
}

const pages: Record<string, CameFrom> = {
  home: { name: "Home", to: "/" },
  "daily-log": { name: "Daily Log", to: "/daily-log" },
  stats: { name: "Stats", to: "/stats" },
  queue: { name: "Reading Queue", to: "/queue" },
  journey: { name: "Journey", to: "/journey" },
};

export function cameFrom(from: string | undefined): CameFrom | undefined {
  if (from === undefined) return undefined;
  const volume = /^volume-(\d{1,3})$/.exec(from)?.[1];
  if (volume !== undefined) return { name: `Volume ${volume}`, to: `/volumes/${volume}` };
  const story = /^story-([\w-]{1,64})$/.exec(from)?.[1];
  if (story !== undefined) return { name: "the story", to: `/side-content/${story}` };
  return Object.hasOwn(pages, from) ? pages[from] : undefined;
}

export function readGuide(search: Record<string, unknown>): Omit<GuideSearch, "scene"> {
  const from = typeof search.from === "string" ? search.from : undefined;
  return { from: cameFrom(from) === undefined ? undefined : from };
}

// The drawings that have already built themselves in this visit (in memory only).
const drawn = new Set<string>();
export const hasDrawn = (topic: string): boolean => drawn.has(topic);
export function markDrawn(topic: string): void {
  drawn.add(topic);
}
/** For tests: a new visit. */
export function forgetDrawn(): void {
  drawn.clear();
}
