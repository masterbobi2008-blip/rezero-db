import { queryOptions } from "@tanstack/react-query";
import { fetchHome, fetchQueue, fetchSession, fetchVersion } from "./client";
import { dropAllViews, kept } from "./kept";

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
