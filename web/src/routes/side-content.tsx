import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StandIn } from "../pages/StandIn";

// A stand-in until the Side content pages are built (phase 19, pick 2a).
export const Route = createFileRoute("/side-content")({
  beforeLoad: requireSignIn,
  staticData: { title: "Side content" },
  component: () => (
    <StandIn title="Side content">Your side stories and their ratings will live here.</StandIn>
  ),
});
