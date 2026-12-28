import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { NoVolume, VolumeLive } from "../pages/volumes/VolumeLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// One volume (phase 45). Its number is all the address says. A volume that isn't there, or an
// address that is no number, is the app's own Page not found.
export const Route = createFileRoute("/volumes_/$number")({
  beforeLoad: requireSignIn,
  staticData: { title: "Volumes", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): { scene?: string } => {
    const scene = sceneFrom(search.scene);
    return { scene: scene === defaultScene ? undefined : scene };
  },
  component: VolumeRoute,
});

function VolumeRoute() {
  const { number } = Route.useParams();
  const scene = sceneFrom(Route.useSearch().scene);
  if (!/^[1-9]\d{0,2}$/.test(number)) return <NoVolume />;
  return <VolumeLive number={Number(number)} scene={scene} />;
}
