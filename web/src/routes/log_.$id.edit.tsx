import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { sceneFrom, defaultScene, type SceneKey } from "../pages/concept3/scenes";
import { EditSession } from "../pages/log/LogReading";

interface EditSearch {
  scene?: Exclude<SceneKey, "summer-evening">;
  from?: string;
}

// Edit session (phase 25): a logged session as it was saved, on Log reading's page. Its
// item can't change; Delete session works at once and goes to the Daily Log, with Undo (phase 28).
export const Route = createFileRoute("/log_/$id/edit")({
  beforeLoad: requireSignIn,
  staticData: { title: "Edit session", layout: "log" },
  validateSearch: (search: Record<string, unknown>): EditSearch => {
    const scene = sceneFrom(search.scene);
    return {
      scene: scene === defaultScene ? undefined : scene,
      from: typeof search.from === "string" ? search.from : undefined,
    };
  },
  component: EditRoute,
});

function EditRoute() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  return <EditSession id={id} scene={sceneFrom(search.scene)} from={search.from} />;
}
