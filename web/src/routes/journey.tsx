import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StandIn } from "../pages/StandIn";

// A stand-in until the Journey pages are built: Home's day number leads here (phase 29).
export const Route = createFileRoute("/journey")({
  beforeLoad: requireSignIn,
  staticData: { title: "Journey" },
  component: () => <StandIn title="Journey">Your journey, day by day, will live here.</StandIn>,
});
