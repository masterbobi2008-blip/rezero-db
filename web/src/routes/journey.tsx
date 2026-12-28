import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import type { JourneySearch } from "../pages/journey/Journey";
import { JourneyLive } from "../pages/journey/JourneyLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

/** What may be open: an arc, a volume or side stories. Anything else in the address is left out. */
const mayOpen = /^(arc|volume|after)-\d{1,3}$/;

// Journey (phases 49 and 50, Bobi's picks in docs/design/journey-picks.md): the reading days as one
// picture. What is open under it is in the address, so Back returns to what was open before. It
// draws its own width and a scene band, and has no round Log button on a wide screen.
export const Route = createFileRoute("/journey")({
  beforeLoad: requireSignIn,
  staticData: { title: "Journey", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): JourneySearch => {
    const scene = sceneFrom(search.scene);
    const open = typeof search.open === "string" && mayOpen.test(search.open);
    const day = typeof search.day === "number" && Number.isInteger(search.day) && search.day > 0;
    return {
      scene: scene === defaultScene ? undefined : scene,
      open: open ? (search.open as string) : undefined,
      day: day ? (search.day as number) : undefined,
    };
  },
  component: JourneyRoute,
});

function JourneyRoute() {
  const search = Route.useSearch();
  return <JourneyLive scene={sceneFrom(search.scene)} open={search.open} day={search.day} />;
}
