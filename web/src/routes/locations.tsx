import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { LocationsLive } from "../pages/locations/LocationsLive";
import { readNames, type NamesSearch } from "../pages/names/address";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// Locations (phase 56, Bobi's picks in docs/design/locations-picks.md): Characters with one wide
// plate and a pin before each name. The tab's title never carries a name.
export const Route = createFileRoute("/locations")({
  beforeLoad: requireSignIn,
  staticData: { title: "Locations", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): NamesSearch => {
    const scene = sceneFrom(search.scene);
    return { ...readNames(search), scene: scene === defaultScene ? undefined : scene };
  },
  component: LocationsRoute,
});

function LocationsRoute() {
  return <LocationsLive search={Route.useSearch()} />;
}
