import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { AddDraftLive } from "../pages/rubric/AddDraft";
import { readSceneSearch } from "../scenes/scenes";

// Add Draft (phase 61, Bobi's picks in docs/design/rubric-picks.md).
export const Route = createFileRoute("/rubric_/new")({
  beforeLoad: requireSignIn,
  staticData: { title: "Add Draft", layout: "band", hideWideLog: true },
  validateSearch: readSceneSearch,
  component: AddDraftRoute,
});

function AddDraftRoute() {
  return <AddDraftLive scene={Route.useSearch().scene} />;
}
