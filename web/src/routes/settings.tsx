import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { SettingsRoom } from "../pages/settings/SettingsRoom";
import { readSceneSearch } from "../scenes/scenes";

// Settings (phase 68, Bobi's picks in docs/design/settings-picks.md): on the laptop with Display
// open beside the list, on the phone the list alone.
export const Route = createFileRoute("/settings")({
  beforeLoad: requireSignIn,
  staticData: { title: "Settings", layout: "band", hideWideLog: true },
  validateSearch: readSceneSearch,
  component: SettingsRoute,
});

function SettingsRoute() {
  return <SettingsRoom scene={Route.useSearch().scene} />;
}
