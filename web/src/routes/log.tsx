import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { sceneFrom, defaultScene, type SceneKey } from "../pages/concept3/scenes";
import { LogReading } from "../pages/log/LogReading";
import { stateFrom, type StateKey } from "../pages/log/sample";

/** The address's search part: the sample state and scene (a design aid until phase 25) and where to go back to. */
interface LogSearch {
  state?: Exclude<StateKey, "opening">;
  scene?: Exclude<SceneKey, "summer-evening">;
  from?: string;
}

// Log reading (phase 24): built from Bobi's picks with made-up samples; nothing is saved
// until phase 25. Home's pill, the Log button and the installed app's shortcut lead here.
// The page draws its own width and a scene band under the top bar (`layout: "log"`).
export const Route = createFileRoute("/log")({
  beforeLoad: requireSignIn,
  staticData: { title: "Log reading", layout: "log" },
  validateSearch: (search: Record<string, unknown>): LogSearch => {
    const state = stateFrom(search.state);
    const scene = sceneFrom(search.scene);
    return {
      state: state === "opening" ? undefined : state,
      scene: scene === defaultScene ? undefined : scene,
      from: typeof search.from === "string" ? search.from : undefined,
    };
  },
  component: LogRoute,
});

function LogRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const state = stateFrom(search.state);
  const scene = sceneFrom(search.scene);
  return (
    <LogReading
      state={state}
      scene={scene}
      from={search.from}
      onState={(next) => {
        void navigate({
          search: (prev) => ({ ...prev, state: next === "opening" ? undefined : next }),
          replace: true,
        });
      }}
      onScene={(next) => {
        void navigate({
          search: (prev) => ({ ...prev, scene: next === defaultScene ? undefined : next }),
          replace: true,
        });
      }}
    />
  );
}
