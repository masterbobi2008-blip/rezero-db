import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { AddStandIn } from "../pages/side-content/StandIns";

// A stand-in for "Add entry" until phase 36.
export const Route = createFileRoute("/side-content_/new")({
  beforeLoad: requireSignIn,
  staticData: { title: "Add entry" },
  component: AddStandIn,
});
