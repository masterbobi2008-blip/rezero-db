import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { defaultScene, sceneFrom, type SceneKey } from "../pages/concept3/scenes";
import { DailyLogLive } from "../pages/daily-log/DailyLogLive";

/** The address's search part: the scene (until the clock phase). */
interface DailyLogSearch {
  scene?: Exclude<SceneKey, "summer-evening">;
}

// The Daily Log (phase 27 built the page from Bobi's picks; phase 28 gave it the server). The
// installed app's long-press shortcut leads here (phase 20). The page draws its own width and a
// scene band under the top bar (`layout: "band"`), and keeps the round Log button and the
// bottom bar.
export const Route = createFileRoute("/daily-log")({
  beforeLoad: requireSignIn,
  staticData: { title: "Daily Log", layout: "band" },
  validateSearch: (search: Record<string, unknown>): DailyLogSearch => {
    const scene = sceneFrom(search.scene);
    return { scene: scene === defaultScene ? undefined : scene };
  },
  component: DailyLogRoute,
});

function DailyLogRoute() {
  const search = Route.useSearch();
  return <DailyLogLive scene={sceneFrom(search.scene)} />;
}
