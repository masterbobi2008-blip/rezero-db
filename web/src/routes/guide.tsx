import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { readGuide, type GuideSearch } from "../pages/guide/address";
import { GuideLive } from "../pages/guide/GuideLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// How it's calculated (phase 65, Bobi's picks in docs/design/how-its-calculated-picks.md): one long
// page of topics, each with an example from his own numbers. The part after `#` is the topic.
export const Route = createFileRoute("/guide")({
  beforeLoad: requireSignIn,
  staticData: { title: "How it’s calculated", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): GuideSearch => {
    const scene = sceneFrom(search.scene);
    return { ...readGuide(search), scene: scene === defaultScene ? undefined : scene };
  },
  component: GuideRoute,
});

function GuideRoute() {
  return <GuideLive search={Route.useSearch()} />;
}
