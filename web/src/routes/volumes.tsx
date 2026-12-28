import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { VolumesLive } from "../pages/volumes/VolumesLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// Volumes (phase 45, Bobi's picks in docs/design/volumes-picks.md): the long shelf and the list by
// arc. It draws its own width and a scene band, and has no round Log button on a wide screen.
export const Route = createFileRoute("/volumes")({
  beforeLoad: requireSignIn,
  staticData: { title: "Volumes", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): { scene?: string } => {
    const scene = sceneFrom(search.scene);
    return { scene: scene === defaultScene ? undefined : scene };
  },
  component: VolumesRoute,
});

function VolumesRoute() {
  return <VolumesLive scene={sceneFrom(Route.useSearch().scene)} />;
}
