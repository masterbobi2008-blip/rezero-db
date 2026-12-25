import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { readStorySearch } from "../pages/story/search";
import { StoryLive } from "../pages/story/StoryLive";

// A side story's page (phase 33 drew it, phase 34 gave it the server). It draws its own width
// and a scene band (`layout: "band"`), and has its own Log reading button on a wide screen.
export const Route = createFileRoute("/side-content_/$id")({
  beforeLoad: requireSignIn,
  staticData: { title: "Story", layout: "band", hideWideLog: true },
  validateSearch: readStorySearch,
  component: StoryRoute,
});

function StoryRoute() {
  const { id } = Route.useParams();
  // Another story starts the page over (its confirm bar, its open sessions).
  return <StoryLive key={id} id={id} search={Route.useSearch()} />;
}
