import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { ObservatoryFrame } from "../pages/concept2/ObservatoryFrame";

// Design concept 2 (phase 15): in no menu, behind sign-in like every page.
// Its own child routes are concept.2.index.tsx and concept.2.volume.$number.tsx.
export const Route = createFileRoute("/concept/2")({
  beforeLoad: requireSignIn,
  component: ObservatoryFrame,
});
