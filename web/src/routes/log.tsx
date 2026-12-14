import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StandIn } from "../pages/StandIn";

// A stand-in until the logging pages are built (phase 19, pick 2a): the round
// Log button leads here.
export const Route = createFileRoute("/log")({
  beforeLoad: requireSignIn,
  staticData: { title: "Log" },
  component: () => <StandIn title="Log">Logging a reading session will happen here.</StandIn>,
});
