import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { ChaptersLive } from "../pages/chapters/ChaptersLive";
import { readSceneSearch, sceneFrom } from "../scenes/scenes";

// The pages a side story's chapters start on, and whether they are tracked (phase 47).
export const Route = createFileRoute("/side-content_/$id_/chapters")({
  beforeLoad: requireSignIn,
  staticData: { title: "Chapters", layout: "band", hideWideLog: true, saveBar: true },
  validateSearch: readSceneSearch,
  component: StoryChaptersRoute,
});

function StoryChaptersRoute() {
  const { id } = Route.useParams();
  return (
    <ChaptersLive key={id} target={{ story: id }} scene={sceneFrom(Route.useSearch().scene)} />
  );
}
