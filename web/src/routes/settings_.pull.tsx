import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { PullPage } from "../pages/settings/Pull";
import { readSceneSearch, sceneFrom } from "../scenes/scenes";

// Pull from the Google Sheet (phase 72): what the sheet says differently, to tick and take.
export const Route = createFileRoute("/settings_/pull")({
  beforeLoad: requireSignIn,
  staticData: { title: "Pull from the sheet", layout: "band", hideWideLog: true },
  validateSearch: readSceneSearch,
  component: PullRoute,
});

function PullRoute() {
  return <PullPage scene={sceneFrom(Route.useSearch().scene)} />;
}
