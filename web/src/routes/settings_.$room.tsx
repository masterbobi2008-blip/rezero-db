import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { SettingsRoom } from "../pages/settings/SettingsRoom";
import { readSceneSearch, type SceneKey } from "../scenes/scenes";

// One room of Settings (phase 68). `?volume=7` is the spine that is chosen in Covers and spines.
export const Route = createFileRoute("/settings_/$room")({
  beforeLoad: requireSignIn,
  staticData: { title: "Settings", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): { scene?: SceneKey; volume?: number } => {
    const volume = Number(search.volume);
    return {
      ...readSceneSearch(search),
      volume: Number.isInteger(volume) && volume > 0 ? volume : undefined,
    };
  },
  component: RoomRoute,
});

function RoomRoute() {
  const { room } = Route.useParams();
  const { scene, volume } = Route.useSearch();
  return <SettingsRoom room={room} scene={scene} volume={volume} />;
}
