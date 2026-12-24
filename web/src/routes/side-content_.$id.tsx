import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { readStorySearch } from "../pages/story/search";
import { StorySample } from "../pages/story/StorySample";

// A side story's page (phase 33), on made-up sample data until phase 34. It draws its own width
// and a scene band (`layout: "band"`), and has its own Log reading button on a wide screen.
export const Route = createFileRoute("/side-content_/$id")({
  beforeLoad: requireSignIn,
  staticData: { title: "Story", layout: "band", hideWideLog: true },
  validateSearch: readStorySearch,
  component: StoryRoute,
});

function StoryRoute() {
  const { id } = Route.useParams();
  return <StorySample id={id} search={Route.useSearch()} />;
}
