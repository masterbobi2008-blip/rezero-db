import { queryOptions } from "@tanstack/react-query";
import {
  ApiProblem,
  fetchChapters,
  fetchCamps,
  fetchCharacters,
  fetchLocations,
  fetchDailyLog,
  fetchDiaryPage,
  fetchHome,
  fetchJourney,
  fetchLogView,
  fetchQueue,
  fetchRankings,
  fetchReadingSession,
  fetchSession,
  fetchSideContent,
  fetchStats,
  fetchNewStoryForm,
  fetchStory,
  fetchStoryForm,
  fetchVersion,
  fetchVolume,
  fetchVolumes,
  fetchWhatsNew,
  type ChapterTarget,
} from "./client";
import { dropAllViews, dropView, kept } from "./kept";

// Query keys start with "views" for anything filtered to the reading
// position (cache.ts drops them when it moves).
// Home, the session check and Log reading's opening view keep a copy of their last answer, shown
// "as of…" when the server can't be reached (phase 26, D15 N5); `networkMode: "always"` lets them
// ask even when the browser says it is offline, so the copy can take over.
const homeKey = ["views", "home"] as const;
export const homeQuery = queryOptions({
  queryKey: homeKey,
  queryFn: () => kept(homeKey, fetchHome),
  networkMode: "always",
});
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
// The Reading Queue (phase 43). While its page is open, asking again sends the queue as the page
// last saw it, so the answer says what another device changed; a visit that starts asks plainly.
const queueKey = ["views", "queue"] as const;
let queueSeen: string | undefined;
export function seeQueue(seen: string | undefined): void {
  queueSeen = seen;
}
export const queueQuery = queryOptions({
  queryKey: queueKey,
  queryFn: () => kept(queueKey, () => fetchQueue(queueSeen)),
  networkMode: "always",
});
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
export const versionQuery = queryOptions({
  queryKey: ["health", "version"],
  queryFn: fetchVersion,
});

// Who is signed in (phase 12). Not a "views" key: a new reading position
// doesn't change it. Asked again after five minutes, or when sign-in or
// sign-out says so; the API itself decides on every other request.
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async () => {
    const session = await kept(["session"], fetchSession, { keep: (s) => s !== null });
    // The server says nobody is signed in: nothing of the last session may open offline.
    if (session === null) await dropAllViews();
    return session;
  },
  staleTime: 5 * 60 * 1000,
  networkMode: "always",
});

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
