import { queryOptions } from "@tanstack/react-query";
import { fetchHome, fetchVersion } from "./client";

// Query keys start with "views" for anything filtered to the reading
// position (cache.ts drops them when it moves).
export const homeQuery = queryOptions({ queryKey: ["views", "home"], queryFn: fetchHome });
export const versionQuery = queryOptions({
  queryKey: ["health", "version"],
  queryFn: fetchVersion,
});
