import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { WhatsNewPage } from "../pages/WhatsNew";

export const Route = createFileRoute("/whats-new")({
  beforeLoad: requireSignIn,
  staticData: { title: "What’s new" },
  component: WhatsNewPage,
});
