import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { readRubric, type RubricSearch } from "../pages/rubric/address";
import { RubricLive } from "../pages/rubric/RubricLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// Rubric (phase 60, Bobi's picks in docs/design/rubric-picks.md): the Current version's rules, what
// was given with it, and every version. The address holds which of the three shows and what is open.
export const Route = createFileRoute("/rubric")({
  beforeLoad: requireSignIn,
  staticData: { title: "Rubric", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): RubricSearch => {
    const scene = sceneFrom(search.scene);
    return { ...readRubric(search), scene: scene === defaultScene ? undefined : scene };
  },
  component: RubricRoute,
});

function RubricRoute() {
  return <RubricLive search={Route.useSearch()} />;
}
