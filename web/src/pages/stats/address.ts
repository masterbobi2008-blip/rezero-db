import type { StatsView } from "../../api/client";
import type { SceneKey } from "../../scenes/scenes";

// What Stats' address holds (docs/design/stats-picks.md, "The address"): the chart, what is
// counted, and the one thing that is pressed. Everything is optional; the defaults are left out.

export type Chart = "weeks" | "total" | "scores";
/** What is counted: the names the server's answer has for the three. */
export type Kind = "all" | "volumes" | "side";

export interface StatsSearch {
  chart?: Exclude<Chart, "weeks">;
  show?: "volumes" | "side-stories";
  /** The open week, by its Monday: "2026-08-03". */
  week?: string;
  /** The first week of a moved window, by its Monday. */
  from?: string;
  volume?: number;
  /** "2026-08". */
  month?: string;
  /** "6-7.99". */
  group?: string;
  more?: "open";
  scene?: Exclude<SceneKey, "summer-evening">;
}

const date = /^\d{4}-\d{2}-\d{2}$/;
const month = /^\d{4}-\d{2}$/;
/** A score group as an address names it; Rankings opens at one too. */
export const groupKey = /^\d{1,2}-\d{1,2}(\.\d{2})?$/;

const text = (value: unknown, shape: RegExp): string | undefined =>
  typeof value === "string" && shape.test(value) ? value : undefined;

/** The address read; anything unknown or malformed is dropped. */
export function readStats(search: Record<string, unknown>): Omit<StatsSearch, "scene"> {
  const { chart, show, volume, more } = search;
  return {
    chart: chart === "total" || chart === "scores" ? chart : undefined,
    show: show === "volumes" || show === "side-stories" ? show : undefined,
    week: text(search.week, date),
    from: text(search.from, date),
    volume:
      typeof volume === "number" && Number.isInteger(volume) && volume > 0 ? volume : undefined,
    month: text(search.month, month),
    group: text(search.group, groupKey),
    more: more === "open" ? "open" : undefined,
  };
}

export const kindOf = (show: StatsSearch["show"]): Kind =>
  show === "volumes" ? "volumes" : show === "side-stories" ? "side" : "all";
export const showOf = (kind: Kind): StatsSearch["show"] =>
  kind === "volumes" ? "volumes" : kind === "side" ? "side-stories" : undefined;

/** A step to another chart is one the Back button undoes; the rest replaces the address. */
export type Change = (next: Partial<StatsSearch>, step?: boolean) => void;

/** How many weeks the chart shows at once. */
export const windowWeeks = 26;

type Weeks = StatsView["weeks"]["weeks"];
const startsOf = (weeks: Weeks) => weeks.filter((w) => w.window !== undefined);

/**
 * The place of the first week shown: the address's, else that of the newest weeks. The open week
 * is always in sight; the window moves just as far as it must.
 */
export function windowAt(weeks: Weeks, from: string | undefined, open: number): number {
  const starts = startsOf(weeks);
  if (starts.length === 0) return 0;
  const asked = starts.findIndex((w) => w.monday === from);
  const at = asked < 0 ? starts.length - 1 : asked;
  if (open < 0) return at;
  if (open < at) return open;
  return Math.max(at, open - windowWeeks + 1);
}

/** What the address says for a window that starts there; nothing for the newest weeks. */
export function fromAt(weeks: Weeks, at: number): string | undefined {
  const starts = startsOf(weeks);
  return at < starts.length - 1 ? starts[at]?.monday : undefined;
}
