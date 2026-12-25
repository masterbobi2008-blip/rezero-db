import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StoryFormLive } from "../pages/story-form/StoryFormLive";
import { readSceneSearch, sceneFrom } from "../scenes/scenes";

// Add entry (phase 36).
export const Route = createFileRoute("/side-content_/new")({
  beforeLoad: requireSignIn,
  staticData: { title: "Add entry", layout: "band", hideWideLog: true, saveBar: true },
  validateSearch: readSceneSearch,
  component: AddRoute,
});

function AddRoute() {
  return <StoryFormLive scene={sceneFrom(Route.useSearch().scene)} />;
}
