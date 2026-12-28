import { createFileRoute, redirect } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";

// Reading is a door, not a place (phase 52.1, F7): its old address goes straight on to the first
// page of the section, and leaves no step behind for Back.
export const Route = createFileRoute("/reading")({
  staticData: { title: "Daily Log" },
  beforeLoad: async (args) => {
    await requireSignIn(args);
    // The router catches a thrown redirect (its documented way); it is not an Error.
    // eslint-disable-next-line @typescript-eslint/only-throw-error
    throw redirect({ to: "/daily-log", replace: true });
  },
});
