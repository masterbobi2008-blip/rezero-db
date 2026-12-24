import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StoryStandIn } from "../pages/side-content/StandIns";

// A stand-in for a story's page until phase 34. The list links here, so coming back can be tried.
export const Route = createFileRoute("/side-content_/$id")({
  beforeLoad: requireSignIn,
  staticData: { title: "Story" },
  component: StoryStandIn,
});
