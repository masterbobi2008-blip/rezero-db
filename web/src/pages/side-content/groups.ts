import type { Schemas } from "../../api/client";
import { formatCount, formatWhole } from "../../format/format";
import { statusWords } from "../../components/StatusIcon";
import { matches, sorted, type Filters, type SortDir, type SortKey } from "./filter";
import type { SideView, Story } from "./model";

// The list's sections and each row's words (phase 31): "Reading now", then one section per arc,
// or one flat list when a sort runs across arcs. Rows are matched, counted and ordered here;
// every score, average and label comes with the data.

export interface Group {
  key: string;
  kind: "reading" | "arc" | "flat";
  title: string;
  /** "2 stories", "4 of 6 stories". */
  count: string;
  average?: Schemas["Score"];
  stories: Story[];
}

const stories = (n: number) => formatCount(n, "story", "stories");

export function groupsOf(
  view: SideView,
  filters: Filters,
  sort: { key: SortKey; dir: SortDir },
  together: boolean,
): Group[] {
  const visible = view.stories.filter((s) => matches(s, filters));
  const flat = sort.key !== "arc" && !together;
  const groups: Group[] = [];
  const reading = visible.filter((s) => s.status === "reading");
  if (reading.length > 0) {
    groups.push({
      key: "reading",
      kind: "reading",
      title: "Reading now",
      count: stories(reading.length),
      stories: sorted(reading, sort.key, sort.dir),
    });
  }
  if (flat) {
    if (visible.length > 0) {
      groups.push({
        key: "all",
        kind: "flat",
        title: "All stories",
        count: stories(visible.length),
        stories: sorted(visible, sort.key, sort.dir),
      });
    }
    return groups;
  }
  // "4 of 6 stories" once a filter (not only the arc tab) is on.
  const narrowed =
    filters.q.trim() !== "" ||
    filters.statuses.length > 0 ||
    view.stories.some((s) => !matches(s, { ...filters, arc: 0 }));
  for (const banner of view.arcs) {
    const rows = visible.filter((s) => s.arc.number === banner.arc.number);
    if (rows.length === 0) continue;
    groups.push({
      key: `arc-${String(banner.arc.number)}`,
      kind: "arc",
      title: banner.arc.label,
      count: narrowed
        ? `${formatWhole(rows.length)} of ${stories(banner.stories)}`
        : stories(banner.stories),
      average: banner.average,
      stories: sorted(rows, sort.key, sort.dir),
    });
  }
  return groups;
}

export const placementWords = (story: Story) =>
  story.placement === undefined ? "–" : `After Volume ${formatWhole(story.placement)}`;

export const charactersWords = (story: Story) =>
  story.mainCharacters.length === 0 ? "–" : story.mainCharacters.map((c) => c.name).join(", ");

export const campWords = (story: Story) => story.camp?.name ?? "–";

export const pagesCell = (story: Story) =>
  story.progress?.cell ?? (story.pages === undefined ? "–" : formatWhole(story.pages));

/** "Collection · Harbour Lights Vol. 1", with "Arc 3 · " first outside the arc sections. */
export function sourceLine(story: Story, kind: Group["kind"]): string {
  const parts = [
    kind === "arc" ? undefined : story.arc.label,
    story.source?.type,
    story.source?.book,
  ];
  return parts.filter((p) => p !== undefined).join(" · ");
}

/** A card's third line: "Completed · After Volume 1 · 10 pages". */
export function cardLine(story: Story, kind: Group["kind"]): string {
  const length =
    story.progress?.words ??
    (story.pages === undefined ? undefined : formatCount(story.pages, "page"));
  const parts = [
    kind === "arc" ? undefined : story.arc.label,
    kind === "reading" ? undefined : statusWords[story.status],
    story.placement === undefined ? undefined : placementWords(story),
    length,
  ];
  return parts.filter((p) => p !== undefined).join(" · ");
}
