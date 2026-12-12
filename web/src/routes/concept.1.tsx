import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { AtlasFrame } from "../pages/concept1/AtlasFrame";

// Design concept 1 (phase 14): in no menu, behind sign-in like every page.
// Its own child routes are concept.1.index.tsx and concept.1.volume.$number.tsx.
export const Route = createFileRoute("/concept/1")({
  beforeLoad: requireSignIn,
  component: AtlasFrame,
});
