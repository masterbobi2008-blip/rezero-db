import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { Settings } from "../pages/Settings";

// A small stand-in (phase 19): the motion switch (the installed-app preview moved to /dev/components in phase 20).
// The full Settings page comes in phase 68.
export const Route = createFileRoute("/settings")({
  beforeLoad: requireSignIn,
  staticData: { title: "Settings" },
  component: Settings,
});
