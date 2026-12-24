import type { Schemas } from "../../api/client";

// What the Side content list shows: the contract's own shapes (`GET /views/side-content`).

export type Status = Schemas["StoryStatus"];
export type Story = Schemas["StoryRow"];
export type SideView = Schemas["SideContentView"];

export const statusOrder: readonly Status[] = [
  "upcoming",
  "reading",
  "completed",
  "bypassed",
  "dropped",
];
