import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { sceneFrom, defaultScene, type SceneKey } from "../pages/concept3/scenes";
import { LogReading } from "../pages/log/LogReading";

/** The address's search part: the item to open on, the scene (until the clock phase) and where to go back to. */
interface LogSearch {
  story?: string;
  volume?: string;
  scene?: Exclude<SceneKey, "summer-evening">;
  from?: string;
  /** A session the server refused, opened again to fix (phase 26). */
  fix?: string;
}

// Log reading (phase 24 built the page, phase 25 gave it the API): it opens on the item logged
// most recently with its next page filled in, or on `?story=` / `?volume=`. Home's pill, the
// Log button and the installed app's shortcut lead here. The page draws its own width and a
// scene band under the top bar (`layout: "log"`).
export const Route = createFileRoute("/log")({
  beforeLoad: requireSignIn,
  staticData: { title: "Log reading", layout: "log" },
  validateSearch: (search: Record<string, unknown>): LogSearch => {
    const scene = sceneFrom(search.scene);
    return {
      story: typeof search.story === "string" && search.story !== "" ? search.story : undefined,
      volume:
        typeof search.volume === "string" || typeof search.volume === "number"
          ? String(search.volume)
          : undefined,
      scene: scene === defaultScene ? undefined : scene,
      from: typeof search.from === "string" ? search.from : undefined,
      fix: typeof search.fix === "string" && search.fix !== "" ? search.fix : undefined,
    };
  },
  component: LogRoute,
});

function LogRoute() {
  const search = Route.useSearch();
  return (
    <LogReading
      scene={sceneFrom(search.scene)}
      from={search.from}
      story={search.story}
      volume={search.volume}
      fix={search.fix}
    />
  );
}
