import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import type { RankSearch } from "../pages/rankings/rank";
import { RankingsLive } from "../pages/rankings/RankingsLive";
import { readSearch } from "../pages/side-content/filter";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// Rankings (phase 41, Bobi's picks in docs/design/rankings-picks.md). The address holds the arc,
// the statuses and the camps, so a filtered ranking can be bookmarked and Back works. Nothing
// here is about logging, so the laptop has no round Log button.
export const Route = createFileRoute("/rankings")({
  beforeLoad: requireSignIn,
  staticData: { title: "Rankings", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): RankSearch => {
    const { arc, status, camp } = readSearch(search);
    const scene = sceneFrom(search.scene);
    return { arc, status, camp, scene: scene === defaultScene ? undefined : scene };
  },
  component: RankingsRoute,
});

function RankingsRoute() {
  return <RankingsLive search={Route.useSearch()} />;
}
