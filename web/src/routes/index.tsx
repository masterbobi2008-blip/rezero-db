import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { HomeLive } from "../pages/home/HomeLive";
import { defaultScene, sceneFrom, type SceneKey } from "../scenes/scenes";

/** The address's search part: the scene (until the clock phase). */
interface HomeSearch {
  scene?: Exclude<SceneKey, "summer-evening">;
}

// Home (phase 29, Bobi's picks in docs/design/concept-3-picks.md). Signed in only (phase 12).
// The page draws its own width and a painted scene under the see-through top bar
// (`layout: "band"`), and keeps the round Log button and the bottom bar. Until the clock phase the
// scene is summer evening, or the one `?scene=` names.
export const Route = createFileRoute("/")({
  beforeLoad: requireSignIn,
  staticData: { title: "Home", layout: "band" },
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const scene = sceneFrom(search.scene);
    return { scene: scene === defaultScene ? undefined : scene };
  },
  component: HomeRoute,
});

function HomeRoute() {
  const search = Route.useSearch();
  return <HomeLive scene={sceneFrom(search.scene)} />;
}
