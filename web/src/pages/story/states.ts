import type { Story } from "./model";
import * as sample from "./sample";
import type { SampleState } from "./search";

// The story each sample state shows (phase 33). Phase 34 deletes this file, search.ts’s list of
// states and the sample.

const stories: Partial<Record<SampleState, Story>> = {
  completed: sample.errand,
  "never-read": sample.ending,
  "rated-not-read": sample.lighthouse,
  "long-title": sample.longTitle,
  "thirty-sessions": sample.thirtySessions,
  "all-titles": sample.allTitles,
  "pages-to-fill": sample.pagesToFill,
  "chapter-problem": sample.chapterProblem,
  "no-chapters": sample.noChapters,
  "partly-rated": sample.partlyRated,
  "not-rated": sample.notRated,
  "twenty-people": sample.twentyPeople,
  "long-note": sample.longNote,
  "with-cover": sample.withCover,
  "three-files": sample.threeFiles,
};

export const storyFor = (state: SampleState): Story => stories[state] ?? sample.lantern;
