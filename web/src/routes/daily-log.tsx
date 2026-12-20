import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { defaultScene, sceneFrom, type SceneKey } from "../pages/concept3/scenes";
import { DailyLogSample } from "../pages/daily-log/DailyLogSample";
import { stateFrom, type StateKey } from "../pages/daily-log/sample";

/** The address's search part: the sample's state and the scene (until the clock phase). */
interface DailyLogSearch {
  state?: Exclude<StateKey, "normal">;
  scene?: Exclude<SceneKey, "summer-evening">;
}

// The Daily Log (phase 27 built the page from Bobi's picks with made-up samples; phase 28
// gives it the server). The installed app's long-press shortcut leads here (phase 20). The
// page draws its own width and a scene band under the top bar (`layout: "band"`), and keeps
// the round Log button and the bottom bar.
export const Route = createFileRoute("/daily-log")({
  beforeLoad: requireSignIn,
  staticData: { title: "Daily Log", layout: "band" },
  validateSearch: (search: Record<string, unknown>): DailyLogSearch => {
    const state = stateFrom(search.state);
    const scene = sceneFrom(search.scene);
    return {
      state: state === "normal" ? undefined : state,
      scene: scene === defaultScene ? undefined : scene,
    };
  },
  component: DailyLogRoute,
});

function DailyLogRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <DailyLogSample
      state={stateFrom(search.state)}
      scene={sceneFrom(search.scene)}
      onState={(state) => {
        void navigate({
          search: (s) => ({ ...s, state: state === "normal" ? undefined : state }),
          replace: true,
        });
      }}
      onScene={(scene) => {
        void navigate({
          search: (s) => ({ ...s, scene: scene === defaultScene ? undefined : scene }),
          replace: true,
        });
      }}
    />
  );
}
