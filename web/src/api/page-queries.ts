// The questions only one page asks, kept out of the first load like calls.ts: queries.ts holds what
// the shell and Home ask. A key starts with "views" for anything filtered to the reading position.
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import {
  fetchAppLog,
  previewSheetPull,
  fetchSettingsView,
  fetchBackups,
  fetchSheet,
  fetchSpines,
  fetchSideContent,
  fetchRankings,
  fetchVolumes,
  fetchVolume,
  fetchJourney,
  fetchStats,
  fetchCharacters,
  fetchGuide,
  fetchLocations,
  fetchCamps,
  fetchRubric,
  fetchRubricVersion,
  fetchChapters,
  fetchStory,
  fetchWhatsNew,
  fetchLogView,
  fetchReadingSession,
  fetchDailyLog,
  fetchDiaryPage,
  fetchNewStoryForm,
  fetchStoryForm,
  type ChapterTarget,
} from "./calls";
import { ApiProblem } from "./client";
import { dropView, kept } from "./kept";

// The Side content list (phase 32): the whole list at once, filtered in the page, so the kept copy
// opens and filters offline.
const sideContentKey = ["views", "side-content"] as const;
export const sideContentQuery = queryOptions({
  queryKey: sideContentKey,
  queryFn: () => kept(sideContentKey, fetchSideContent),
  networkMode: "always",
});
// The rankings (phase 41): the whole list at once, ranked inside a filter by the page.
const rankingsKey = ["views", "rankings"] as const;
export const rankingsQuery = queryOptions({
  queryKey: rankingsKey,
  queryFn: () => kept(rankingsKey, fetchRankings),
  networkMode: "always",
});
// The Volumes pages (phase 45): the overview, and each volume that has been opened, keep a copy.
const volumesKey = ["views", "volumes"] as const;
export const volumesQuery = queryOptions({
  queryKey: volumesKey,
  queryFn: () => kept(volumesKey, fetchVolumes),
  networkMode: "always",
});
export function volumeQuery(number: number) {
  const key = ["views", "volume", number] as const;
  return queryOptions({
    queryKey: key,
    queryFn: () => kept(key, () => fetchVolume(number)),
    networkMode: "always",
    retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
  });
}
// Journey (phase 49): one answer holds the whole page, so its copy opens everything offline.
const journeyKey = ["views", "journey"] as const;
export const journeyQuery = queryOptions({
  queryKey: journeyKey,
  queryFn: () => kept(journeyKey, fetchJourney),
  networkMode: "always",
});
// Stats (phase 52): one answer for the three charts, so every switch is instant and works offline.
const statsKey = ["views", "stats"] as const;
export const statsQuery = queryOptions({
  queryKey: statsKey,
  queryFn: () => kept(statsKey, fetchStats),
  networkMode: "always",
});
// Characters (phase 54): one answer with every opened character, so a swap is instant and works
// offline.
const charactersKey = ["views", "characters"] as const;
export const charactersQuery = queryOptions({
  queryKey: charactersKey,
  queryFn: () => kept(charactersKey, fetchCharacters),
  networkMode: "always",
});
// Locations (phase 56): the same for places.
const locationsKey = ["views", "locations"] as const;
export const locationsQuery = queryOptions({
  queryKey: locationsKey,
  queryFn: () => kept(locationsKey, fetchLocations),
  networkMode: "always",
});
// Camps (phase 58): every camp as a shelf, each one opened too.
const campsKey = ["views", "camps"] as const;
export const campsQuery = queryOptions({
  queryKey: campsKey,
  queryFn: () => kept(campsKey, fetchCamps),
  networkMode: "always",
});
// Settings (phase 68): the account's settings, and the volumes with their spine pictures.
const settingsKey = ["views", "settings"] as const;
export const settingsQuery = queryOptions({
  queryKey: settingsKey,
  queryFn: () => kept(settingsKey, fetchSettingsView),
  networkMode: "always",
});
// The Google Sheet (phase 71): its state holds nothing of the reading position. While a push runs
// it is asked again every moment, while a save waits every few seconds, and else never by itself.
const sheetKey = ["sheet"] as const;
export const sheetQuery = queryOptions({
  queryKey: sheetKey,
  queryFn: () => kept(sheetKey, fetchSheet),
  networkMode: "always",
  staleTime: 0,
  refetchInterval: ({ state: { data } }) =>
    data?.state === "pushing" ? 1500 : data?.state === "waiting" && data.again ? 5000 : false,
});
// The backups (phase 73): while one runs, or a check of one (phase 74), they are asked again every
// moment, else never by themselves.
const backupsKey = ["backups"] as const;
export const backupsQuery = queryOptions({
  queryKey: backupsKey,
  queryFn: () => kept(backupsKey, fetchBackups),
  networkMode: "always",
  staleTime: 0,
  refetchInterval: ({ state: { data } }) =>
    data?.state === "running" || data?.backups.some((one) => one.check?.state === "checking")
      ? 2000
      : false,
});
/** What Pull offers (phase 72): read once per visit, never kept, and never read again by itself. */
export const pullQuery = queryOptions({
  queryKey: ["pull"],
  queryFn: previewSheetPull,
  networkMode: "always",
  staleTime: Infinity,
  gcTime: 0,
  retry: false,
});
const spinesKey = ["views", "spines"] as const;
export const spinesQuery = queryOptions({
  queryKey: spinesKey,
  queryFn: () => kept(spinesKey, fetchSpines),
  networkMode: "always",
});
/** The log page: never kept on the device, and asked again whenever it opens. */
export function appLogQuery(q: string, problems: boolean) {
  return queryOptions({
    queryKey: ["app-log", q, problems],
    queryFn: () => fetchAppLog(q, problems),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}
// How it's calculated (phase 65): every topic with its example.
const guideKey = ["views", "guide"] as const;
export const guideQuery = queryOptions({
  queryKey: guideKey,
  queryFn: () => kept(guideKey, fetchGuide),
  networkMode: "always",
});
// Rubric (phase 60): the Current version's rules, every rated story in them, and the versions.
export const rubricKey = ["views", "rubric"] as const;
export const rubricQuery = queryOptions({
  queryKey: rubricKey,
  queryFn: () => kept(rubricKey, fetchRubric),
  networkMode: "always",
});
// The page of one version (phase 63); one that isn't there loses its copy.
export function rubricVersionQuery(code: string) {
  const key = ["views", "rubric-version", code.toLowerCase()] as const;
  return queryOptions({
    queryKey: key,
    queryFn: async () => {
      try {
        return await kept(key, () => fetchRubricVersion(code));
      } catch (error) {
        if (error instanceof ApiProblem && error.status === 404) await dropView(key);
        throw error;
      }
    },
    networkMode: "always",
    retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
  });
}
// The chapter map editor (phase 47): a volume's or a story's, with a copy to look at offline.
export function chaptersQuery(target: ChapterTarget) {
  const key =
    "volume" in target
      ? (["views", "chapters", "volume", target.volume] as const)
      : (["views", "chapters", "story", target.story] as const);
  return queryOptions({
    queryKey: key,
    queryFn: () => kept(key, () => fetchChapters(target)),
    networkMode: "always",
    // Opened again, it is asked for again: an old answer would look like another device's change.
    gcTime: 0,
    retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
  });
}
// A side story's page (phase 34): each story that has been opened keeps its copy, so it opens
// again offline. One that is gone (404) takes its copy with it.
export function storyQuery(id: string) {
  const key = ["views", "story", id] as const;
  return queryOptions({
    queryKey: key,
    queryFn: async () => {
      try {
        return await kept(key, () => fetchStory(id));
      } catch (error) {
        if (error instanceof ApiProblem && error.status === 404) await dropView(key);
        throw error;
      }
    },
    networkMode: "always",
    retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
  });
}

// The release notes (phase 13): built into the program, so they don't depend
// on the reading position (not a "views" key) and change only with a new
// version. The page asks again when the tab comes back, like every page.
export const whatsNewQuery = queryOptions({
  queryKey: ["whats-new"],
  queryFn: fetchWhatsNew,
});

// Log reading (phase 25). The opening view is asked for once per visit (the page keeps its own
// form from then on), so it is never refetched by itself; "views" keys are still dropped when
// the reading position moves. A story or volume that isn't there is a 404: no retry.
export function logViewQuery(story: string | undefined, volume: string | undefined) {
  const key = ["views", "log", story ?? "", volume ?? ""] as const;
  return queryOptions({
    queryKey: key,
    queryFn: () => kept(key, () => fetchLogView(story, volume)),
    networkMode: "always",
    staleTime: Infinity,
    gcTime: 0,
    retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
  });
}

/** A logged session, for the edit page. */
export function readingSessionQuery(id: string) {
  return queryOptions({
    queryKey: ["views", "reading-session", id],
    queryFn: () => fetchReadingSession(id),
    staleTime: Infinity,
    gcTime: 0,
    retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
  });
}

// The Daily Log (phase 28): the view keeps a copy for offline like Home; a diary page is asked for
// by month and by where it starts, and the pages already seen are kept too, so a folded month
// that was open opens again offline. A month that isn't there is a 404: no retry.
const dailyLogKey = ["views", "daily-log"] as const;
export const dailyLogQuery = queryOptions({
  queryKey: dailyLogKey,
  queryFn: () => kept(dailyLogKey, fetchDailyLog),
  networkMode: "always",
});

/** One diary page of a month: its first (no `from`), the one after `before`, or down to `through`. */
export function diaryPageQuery(month: string, from: { before?: string; through?: string } = {}) {
  const key = [
    "views",
    "daily-log",
    "diary",
    month,
    from.before ?? "",
    from.through ?? "",
  ] as const;
  return queryOptions({
    queryKey: key,
    queryFn: () => kept(key, () => fetchDiaryPage(month, from)),
    networkMode: "always",
    staleTime: Infinity,
    retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
  });
}

// Add entry and Edit story (phase 36): asked for once per visit, because the page keeps its own
// form from then on. Never kept for offline. A story that isn't there is a 404: no retry.
export function storyFormQuery(id: string | undefined) {
  return queryOptions({
    queryKey: ["views", "story-form", id ?? ""],
    queryFn: () => (id === undefined ? fetchNewStoryForm() : fetchStoryForm(id)),
    staleTime: Infinity,
    gcTime: 0,
    retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
  });
}
