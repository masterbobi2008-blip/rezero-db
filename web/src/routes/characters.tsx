import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { CharactersLive } from "../pages/characters/CharactersLive";
import { readNames, type NamesSearch } from "../pages/names/address";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// Characters (phase 54, Bobi's picks in docs/design/characters-picks.md): name plates, and one
// opened beside them. The address holds the search, the order and who is open; opening somebody
// is a step for the Back button. The tab's title never carries a name.
export const Route = createFileRoute("/characters")({
  beforeLoad: requireSignIn,
  staticData: { title: "Characters", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): NamesSearch => {
    const scene = sceneFrom(search.scene);
    return { ...readNames(search), scene: scene === defaultScene ? undefined : scene };
  },
  component: CharactersRoute,
});

function CharactersRoute() {
  return <CharactersLive search={Route.useSearch()} />;
}
