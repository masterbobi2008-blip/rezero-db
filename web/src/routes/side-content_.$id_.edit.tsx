import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StoryFormLive } from "../pages/story-form/StoryFormLive";
import { readSceneSearch, sceneFrom, type SceneKey } from "../scenes/scenes";

interface EditSearch {
  scene?: SceneKey;
  /** The Draft whose page asked for a rating (phase 63): its block is open, and a save goes back there. */
  rate?: string;
}

// Edit story (phase 36).
export const Route = createFileRoute("/side-content_/$id_/edit")({
  beforeLoad: requireSignIn,
  staticData: { title: "Edit story", layout: "band", hideWideLog: true, saveBar: true },
  validateSearch: (search: Record<string, unknown>): EditSearch => ({
    ...readSceneSearch(search),
    rate:
      typeof search.rate === "string" && /^[\w.-]{1,12}$/.test(search.rate)
        ? search.rate
        : undefined,
  }),
  component: EditRoute,
});

function EditRoute() {
  const { id } = Route.useParams();
  const { scene, rate } = Route.useSearch();
  return <StoryFormLive key={id} id={id} scene={sceneFrom(scene)} rate={rate} />;
}
