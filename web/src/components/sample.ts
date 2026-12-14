import type { Schemas } from "../api/client";
import { bandRanges } from "../design/tokens";

// Made-up data for the component tests and the showcase page (phase 18): invented
// titles and scores in the shapes the API sends. Nothing here is from the story.
// The band's `name` is whatever the contract's enum allows today; the components
// never read it (they use `number` and `label`, as the API sends them).

type Band = Schemas["ScoreBand"];
const names: Band["name"][] = ["red", "orange", "yellow", "green", "teal", "ocean", "sapphire"];

function score(shown: string, exact: string, number: number): Schemas["Score"] {
  return {
    exact,
    shown,
    band: {
      number,
      name: names[number - 1] ?? "red",
      range: bandRanges[number - 1] ?? "",
      label: `Score band ${bandRanges[number - 1] ?? ""}`,
    },
  };
}

/** One score in each of the seven bands, lowest to highest. */
export const sampleScores: readonly Schemas["Score"][] = [
  score("1.20", "1.2", 1),
  score("3.00", "3", 2),
  score("4.50", "4.5", 3),
  score("5.08", "5.075", 4),
  score("7.00", "7", 5),
  score("8.50", "8.5", 6),
  score("9.50", "9.5", 7),
];

export interface SampleRow {
  id: string;
  title: string;
  details: string;
  status: Schemas["StoryStatus"];
  score: Schemas["Score"] | null;
}

/** Invented side-story rows, one of each status. */
export const sampleRows: readonly SampleRow[] = [
  {
    id: "a",
    title: "The Lantern Road",
    details: "Short story · 24 pages · Read in 3 days",
    status: "completed",
    score: sampleScores[5] ?? null,
  },
  {
    id: "b",
    title: "Salt and Paper Moons",
    details: "Short story · 41 pages · Page 17 of 41",
    status: "reading",
    score: null,
  },
  {
    id: "c",
    title: "A Quiet Almanac",
    details: "Collection · 112 pages",
    status: "upcoming",
    score: null,
  },
  {
    id: "d",
    title: "Weather for Windmills",
    details: "Short story · 18 pages · Left out for now",
    status: "bypassed",
    score: null,
  },
  {
    id: "e",
    title: "Marigold Station",
    details: "Short story · 30 pages · Stopped at page 9",
    status: "dropped",
    score: sampleScores[1] ?? null,
  },
];
