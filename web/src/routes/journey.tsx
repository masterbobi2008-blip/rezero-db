import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { JourneyLive } from "../pages/journey/JourneyLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

/** What may be open: an arc ("arc-2"). Anything else in the address is left out. */
const mayOpen = /^arc-\d{1,3}$/;

// Journey (phase 49, Bobi's picks in docs/design/journey-picks.md): the reading days as one
// picture. What is open under it is in the address, so Back returns to what was open before. It
// draws its own width and a scene band, and has no round Log button on a wide screen.
export const Route = createFileRoute("/journey")({
  beforeLoad: requireSignIn,
  staticData: { title: "Journey", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): { scene?: string; open?: string } => {
    const scene = sceneFrom(search.scene);
    const open = typeof search.open === "string" && mayOpen.test(search.open);
    return {
      scene: scene === defaultScene ? undefined : scene,
      open: open ? (search.open as string) : undefined,
    };
  },
  component: JourneyRoute,
});

function JourneyRoute() {
  const search = Route.useSearch();
  return <JourneyLive scene={sceneFrom(search.scene)} open={search.open} />;
}
