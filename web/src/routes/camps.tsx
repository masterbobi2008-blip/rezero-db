import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { CampsLive } from "../pages/camps/CampsLive";
import type { CampsSearch } from "../pages/camps/CampsPage";
import { readNames } from "../pages/names/address";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// Camps (phase 58, Bobi's picks in docs/design/camps-picks.md): every camp a shelf, every story a
// book on it, and one opened beside them. The address holds which one is open; opening one is a
// step for the Back button. The tab's title never carries a name.
export const Route = createFileRoute("/camps")({
  beforeLoad: requireSignIn,
  staticData: { title: "Camps", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): CampsSearch => {
    const { open, stories } = readNames(search);
    const scene = sceneFrom(search.scene);
    return { open, stories, scene: scene === defaultScene ? undefined : scene };
  },
  component: CampsRoute,
});

function CampsRoute() {
  return <CampsLive search={Route.useSearch()} />;
}
