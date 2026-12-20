import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { StandIn } from "../pages/StandIn";

// A stand-in until the Volumes page is built: a spine on Home's shelf leads here (phase 29).
// It names no volume, so a number typed into the address says nothing about the story.
export const Route = createFileRoute("/volumes/$number")({
  beforeLoad: requireSignIn,
  staticData: { title: "Volumes" },
  component: () => <StandIn title="Volumes">Each volume’s own page will live here.</StandIn>,
});
