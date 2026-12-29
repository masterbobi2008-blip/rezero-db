import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { readVersion, type VersionSearch } from "../pages/rubric/version/address";
import { VersionLive } from "../pages/rubric/version/VersionLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// The page of a version that isn't Current (phase 63, Bobi's picks in
// docs/design/rubric-version-picks.md). The Current one's address leads to Rubric.
export const Route = createFileRoute("/rubric_/$code")({
  beforeLoad: requireSignIn,
  staticData: { title: "Rubric version", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): VersionSearch => {
    const scene = sceneFrom(search.scene);
    return { ...readVersion(search), scene: scene === defaultScene ? undefined : scene };
  },
  component: VersionRoute,
});

function VersionRoute() {
  const { code } = Route.useParams();
  return <VersionLive key={code} code={code} search={Route.useSearch()} />;
}
