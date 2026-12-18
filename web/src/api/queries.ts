import { queryOptions } from "@tanstack/react-query";
import {
  ApiProblem,
  fetchHome,
  fetchLogView,
  fetchReadingSession,
  fetchSession,
  fetchVersion,
  fetchWhatsNew,
} from "./client";

// Query keys start with "views" for anything filtered to the reading
// position (cache.ts drops them when it moves).
export const homeQuery = queryOptions({ queryKey: ["views", "home"], queryFn: fetchHome });
export const versionQuery = queryOptions({
  queryKey: ["health", "version"],
  queryFn: fetchVersion,
});

// Who is signed in (phase 12). Not a "views" key: a new reading position
// doesn't change it. Asked again after five minutes, or when sign-in or
// sign-out says so; the API itself decides on every other request.
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: fetchSession,
  staleTime: 5 * 60 * 1000,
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
  return queryOptions({
    queryKey: ["views", "log", story ?? "", volume ?? ""],
    queryFn: () => fetchLogView(story, volume),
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
