import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { defaultScene, sceneFrom, type SceneKey } from "../scenes/scenes";
import { DailyLogLive } from "../pages/daily-log/DailyLogLive";

/** The address's search part: the scene (until the clock phase), and the day to open at. */
interface DailyLogSearch {
  scene?: Exclude<SceneKey, "summer-evening">;
  /** "2026-08-13": the diary opens there (Journey's day window, phase 50). */
  day?: string;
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
    const day = typeof search.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(search.day);
    return {
      scene: scene === defaultScene ? undefined : scene,
      day: day ? (search.day as string) : undefined,
    };
  },
  component: DailyLogRoute,
});

function DailyLogRoute() {
  const search = Route.useSearch();
  return <DailyLogLive scene={sceneFrom(search.scene)} day={search.day} />;
}
