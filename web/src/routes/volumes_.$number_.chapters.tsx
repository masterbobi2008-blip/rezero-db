import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { ChaptersLive } from "../pages/chapters/ChaptersLive";
import { NoVolume } from "../pages/volumes/VolumeLive";
import { readSceneSearch, sceneFrom } from "../scenes/scenes";

// The pages a volume's chapters start on (phase 47). A volume that isn't there, or isn't begun,
// is the app's own Page not found, which says nothing about it.
export const Route = createFileRoute("/volumes_/$number_/chapters")({
  beforeLoad: requireSignIn,
  staticData: { title: "Chapters", layout: "band", hideWideLog: true, saveBar: true },
  validateSearch: readSceneSearch,
  component: VolumeChaptersRoute,
});

function VolumeChaptersRoute() {
  const { number } = Route.useParams();
  const scene = sceneFrom(Route.useSearch().scene);
  if (!/^[1-9]\d{0,2}$/.test(number)) return <NoVolume />;
  return <ChaptersLive key={number} target={{ volume: Number(number) }} scene={scene} />;
}
