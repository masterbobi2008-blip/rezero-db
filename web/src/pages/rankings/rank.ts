import type { Schemas } from "../../api/client";
import { formatCount, formatWhole } from "../../format/format";
import { filtersFrom, type Filters } from "../side-content/filter";
import type { Status } from "../side-content/model";
import type { SceneKey } from "../../scenes/scenes";

// Filtering the rankings and counting places (phase 41, Bobi's picks). The server sends every
// scored story in rank order; inside a filter this file only counts how many come before. Two
// stories are tied exactly when the server gave them the same rank, so no score is compared.

export type RankingsView = Schemas["RankingsView"];
export type RankedStory = Schemas["RankedStory"];

export type RankFilters = Pick<Filters, "arc" | "statuses" | "camps">;
export const noRankFilters: RankFilters = { arc: 0, statuses: [], camps: [] };

/** The address: `/rankings?arc=2&status=completed,reading&camp=…`. */
export interface RankSearch {
  arc?: number;
  status?: string;
  camp?: string;
  /** "6-7.99": the page opens at this score group (from Stats, phase 52). */
  group?: string;
  scene?: Exclude<SceneKey, "summer-evening">;
}

export function rankFilters(search: RankSearch): RankFilters {
  const { arc, statuses, camps } = filtersFrom(search);
  return { arc, statuses, camps };
}

export function rankSearch(f: RankFilters): Pick<RankSearch, "arc" | "status" | "camp"> {
  return {
    arc: f.arc === 0 ? undefined : f.arc,
    status: f.statuses.length === 0 ? undefined : f.statuses.join(","),
    camp: f.camps.length === 0 ? undefined : f.camps.join(","),
  };
}

/** The Side content list with the same filters, on its unscored stories. */
export const unscoredSearch = (f: RankFilters) => ({ ...rankSearch(f), score: "un" });

/** Each chosen status or camp is one filter; the arc tab is not. */
export const chosenCount = (f: RankFilters) => f.statuses.length + f.camps.length;
export const isNarrowed = (f: RankFilters) => f.arc !== 0 || chosenCount(f) > 0;

interface Matchable {
  arc: number;
  status: Status;
  campId?: string;
}

/** Whether a story passes every filter, except the one named (to count what picking it gives). */
export function passes(story: Matchable, f: RankFilters, except?: keyof RankFilters): boolean {
  if (except !== "arc" && f.arc !== 0 && story.arc !== f.arc) return false;
  if (except !== "statuses" && f.statuses.length > 0 && !f.statuses.includes(story.status)) {
    return false;
  }
  return except === "camps" || f.camps.length === 0 || f.camps.includes(story.campId ?? "none");
}

/** One story with its place in the list being shown. */
export interface Placed {
  story: RankedStory;
  /** The place in this list: 1, 2, 2, 4. */
  place: number;
  /** Another story in this list has the same place. */
  shared: boolean;
}

export function placed(view: RankingsView, f: RankFilters): Placed[] {
  const rows = view.stories.filter((s) => passes(s, f));
  return rows.map((story) => ({
    story,
    place: rows.findIndex((s) => s.rank === story.rank) + 1,
    shared: rows.filter((s) => s.rank === story.rank).length > 1,
  }));
}

/** Rows that share one number stand together; most entries hold a single row. */
export interface Entry {
  place: number;
  rows: Placed[];
}

export interface ScoreGroup {
  band: number;
  heading: string;
  /** "4 stories, 3 on the podium". */
  count: string;
  entries: Entry[];
}

/** A group as the address names it: "6 to 7.99" is "6-7.99". */
export const groupKey = (heading: string) => heading.replace(" to ", "-");

const stories = (n: number) => formatCount(n, "story", "stories");
const bandOf = (p: Placed) => p.story.score.score.band.number;

/** The list under the podium, in score groups. A group that is all on the podium has none. */
export function groupsOf(view: RankingsView, rows: readonly Placed[]): ScoreGroup[] {
  const rest = rows.slice(3);
  return view.groups.flatMap(({ band, heading }) => {
    const here = rest.filter((p) => bandOf(p) === band);
    if (here.length === 0) return [];
    const total = rows.filter((p) => bandOf(p) === band).length;
    const onPodium = total - here.length;
    const entries: Entry[] = [];
    for (const row of here) {
      const last = entries.at(-1);
      if (last !== undefined && last.place === row.place) last.rows.push(row);
      else entries.push({ place: row.place, rows: [row] });
    }
    return [
      {
        band,
        heading,
        count: stories(total) + (onPodium > 0 ? `, ${formatWhole(onPodium)} on the podium` : ""),
        entries,
      },
    ];
  });
}

/** "11 of 26 stories · Arc 2 · 1 filter"; the server's own sentence when nothing is filtered. */
export function subtitleOf(view: RankingsView, f: RankFilters, shown: number): string {
  if (!isNarrowed(f)) return view.subtitle ?? "";
  const chosen = chosenCount(f);
  const parts = [`${formatWhole(shown)} of ${stories(view.stories.length)}`];
  if (f.arc !== 0) parts.push(arcLabel(view, f.arc));
  if (chosen > 0) parts.push(formatCount(chosen, "filter"));
  return parts.join(" · ");
}

const arcLabel = (view: RankingsView, arc: number) =>
  view.arcs.find((a) => a.number === arc)?.label ?? `Arc ${formatWhole(arc)}`;

/** The slim bar's words: "26 stories" or the filtered subtitle. */
export const slimWords = (view: RankingsView, f: RankFilters, shown: number) =>
  isNarrowed(f) ? subtitleOf(view, f, shown) : stories(view.stories.length);

/** What a screen reader hears for a rank: "Rank 6, shared", "Rank 4 of 11, 18 overall". */
export function rankWords(p: Placed, filteredTotal: number | undefined): string {
  const shared = p.shared ? ", shared" : "";
  if (filteredTotal === undefined) return `Rank ${formatWhole(p.place)}${shared}`;
  return `Rank ${formatWhole(p.place)} of ${formatWhole(filteredTotal)}${shared}, ${overallWords(p)}`;
}

export const overallWords = (p: Placed) => `${formatWhole(p.story.rank)} overall`;

/** With an arc chosen the detail line leaves the arc out. */
export const detailOf = (story: RankedStory, f: RankFilters) =>
  f.arc === 0 ? story.detail : story.detailInArc;

/** The height a podium step stands at: tied stories share the higher one. */
export function stepLevel(rows: readonly Placed[], i: number): number {
  return rows.findIndex((p) => p.place === rows[i]?.place) + 1;
}
