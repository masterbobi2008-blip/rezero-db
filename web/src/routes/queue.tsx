import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { QueueLive } from "../pages/queue/QueueLive";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// The Reading Queue (phase 43, Bobi's picks in docs/design/reading-queue-picks.md). `open` is the
// opened item's ID, never its title. It draws its own width and a scene band, and has its own Log
// reading button on a wide screen.
export const Route = createFileRoute("/queue")({
  beforeLoad: requireSignIn,
  staticData: { title: "Reading Queue", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): { scene?: string; open?: string } => {
    const scene = sceneFrom(search.scene);
    return {
      scene: scene === defaultScene ? undefined : scene,
      open: typeof search.open === "string" && search.open !== "" ? search.open : undefined,
    };
  },
  component: QueueRoute,
});

function QueueRoute() {
  const { scene, open } = Route.useSearch();
  return <QueueLive scene={sceneFrom(scene)} open={open} />;
}
