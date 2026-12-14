import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StandIn } from "../pages/StandIn";

// A stand-in until the Daily Log is built (phase 28). The installed app's long-press
// shortcut leads here (phase 20, pick 4a).
export const Route = createFileRoute("/daily-log")({
  beforeLoad: requireSignIn,
  staticData: { title: "Daily Log" },
  component: () => (
    <StandIn title="Daily Log">Each day’s reading, with its numbers, will show here.</StandIn>
  ),
});
