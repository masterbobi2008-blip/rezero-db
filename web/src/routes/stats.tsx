import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { readStats, type StatsSearch } from "../pages/stats/address";
import { StatsLive } from "../pages/stats/StatsLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// Stats (phase 52, Bobi's picks in docs/design/stats-picks.md): one stage with three charts. The
// address holds the chart and what is pressed; another chart is a step for the Back button.
export const Route = createFileRoute("/stats")({
  beforeLoad: requireSignIn,
  staticData: { title: "Stats", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): StatsSearch => {
    const scene = sceneFrom(search.scene);
    return { ...readStats(search), scene: scene === defaultScene ? undefined : scene };
  },
  component: StatsRoute,
});

function StatsRoute() {
  return <StatsLive search={Route.useSearch()} />;
}
