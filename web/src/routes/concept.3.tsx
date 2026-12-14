import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { SpiritFrame } from "../pages/concept3/SpiritFrame";
import { validateSpiritSearch } from "../pages/concept3/scenes";

// Design concept 3 (phase 16): in no menu, behind sign-in like every page. The
// sample and the scene live in the address, for both of its pages. Its child
// routes are concept.3.index.tsx and concept.3.volume.$number.tsx.
export const Route = createFileRoute("/concept/3")({
  beforeLoad: requireSignIn,
  staticData: { title: "Design concept 3" },
  validateSearch: validateSpiritSearch,
  component: SpiritFrame,
});
