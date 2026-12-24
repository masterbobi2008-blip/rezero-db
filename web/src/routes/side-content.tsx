import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { readSearch, type SideSearch } from "../pages/side-content/filter";
import { SideContentLive } from "../pages/side-content/SideContentLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// The Side content list (phase 31 built it from Bobi's picks, phase 32 gave it the server). The
// address holds the search, filters, arc, sort, view and "Keep arcs together", so a filtered
// list can be bookmarked and Back works. The page draws its own width and a scene band under the
// top bar (`layout: "band"`).
export const Route = createFileRoute("/side-content")({
  beforeLoad: requireSignIn,
  staticData: { title: "Side content", layout: "band" },
  validateSearch: (search: Record<string, unknown>): SideSearch => {
    const scene = sceneFrom(search.scene);
    return { ...readSearch(search), scene: scene === defaultScene ? undefined : scene };
  },
  component: SideContentRoute,
});

function SideContentRoute() {
  return <SideContentLive search={Route.useSearch()} />;
}
