import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StandIn } from "../pages/StandIn";

// A stand-in until the Explore pages are built (phase 19, pick 2a).
export const Route = createFileRoute("/explore")({
  beforeLoad: requireSignIn,
  staticData: { title: "Explore" },
  component: () => (
    <StandIn title="Explore">
      Characters and places, shown only as far as you have read, will live here.
    </StandIn>
  ),
});
