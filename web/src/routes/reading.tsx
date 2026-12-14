import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StandIn } from "../pages/StandIn";

// A stand-in until the Reading pages are built (phase 19, pick 2a).
export const Route = createFileRoute("/reading")({
  beforeLoad: requireSignIn,
  staticData: { title: "Reading" },
  component: () => (
    <StandIn title="Reading">Your volumes, chapters and queue will live here.</StandIn>
  ),
});
