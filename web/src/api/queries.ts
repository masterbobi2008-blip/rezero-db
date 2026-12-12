import { queryOptions } from "@tanstack/react-query";
import { fetchHome, fetchSession, fetchVersion } from "./client";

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
