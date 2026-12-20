import { createFileRoute, Link } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { Icon } from "../components/icons";
import { StandIn } from "../pages/StandIn";

// A stand-in until the Reading pages are built (phase 19, pick 2a). The Daily Log (phase 27)
// belongs to Reading, so its link lives here until the real page has a place for it.
export const Route = createFileRoute("/reading")({
  beforeLoad: requireSignIn,
  staticData: { title: "Reading" },
  component: () => (
    <div className="space-y-6">
      <StandIn title="Reading">Your volumes, chapters and queue will live here.</StandIn>
      <p>
        <Link
          to="/daily-log"
          className="inline-flex min-h-11 items-center gap-2 text-action-ink underline underline-offset-4"
        >
          <Icon name="table" size={20} />
          Daily Log
        </Link>
      </p>
    </div>
  ),
});
