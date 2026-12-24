import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { readSearch } from "../pages/side-content/filter";
import { SideContentSample } from "../pages/side-content/SideContentSample";
import { sampleStateFrom, type SideSearch } from "../pages/side-content/states";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// The Side content list (phase 31, built from Bobi's picks with made-up stories; phase 32 gives
// it the server). The address holds the search, filters, arc, sort, view and "Keep arcs
// together", so a filtered list can be bookmarked and Back works. The page draws its own width
// and a scene band under the top bar (`layout: "band"`).
export const Route = createFileRoute("/side-content")({
  beforeLoad: requireSignIn,
  staticData: { title: "Side content", layout: "band" },
  validateSearch: (search: Record<string, unknown>): SideSearch => {
    const scene = sceneFrom(search.scene);
    return {
      ...readSearch(search),
      state: sampleStateFrom(search.state),
      scene: scene === defaultScene ? undefined : scene,
    };
  },
  component: SideContentRoute,
});

function SideContentRoute() {
  return <SideContentSample search={Route.useSearch()} />;
}
