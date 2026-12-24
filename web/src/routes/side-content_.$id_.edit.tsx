import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { EditStandIn } from "../pages/side-content/StandIns";

// A stand-in for editing a story until phases 35 and 36.
export const Route = createFileRoute("/side-content_/$id_/edit")({
  beforeLoad: requireSignIn,
  staticData: { title: "Edit story" },
  component: EditStandIn,
});
