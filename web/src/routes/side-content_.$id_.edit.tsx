import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StoryFormLive } from "../pages/story-form/StoryFormLive";
import { readSceneSearch, sceneFrom } from "../scenes/scenes";

// Edit story (phase 36).
export const Route = createFileRoute("/side-content_/$id_/edit")({
  beforeLoad: requireSignIn,
  staticData: { title: "Edit story", layout: "band", hideWideLog: true, saveBar: true },
  validateSearch: readSceneSearch,
  component: EditRoute,
});

function EditRoute() {
  const { id } = Route.useParams();
  return <StoryFormLive key={id} id={id} scene={sceneFrom(Route.useSearch().scene)} />;
}
