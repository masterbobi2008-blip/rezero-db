import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { WaitingPage } from "../pages/Waiting";

// The sessions saved on this device that the server hasn't taken yet (phase 26, D15 N1).
export const Route = createFileRoute("/waiting")({
  beforeLoad: requireSignIn,
  staticData: { title: "Waiting to send" },
  component: WaitingPage,
});
