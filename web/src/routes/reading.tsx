import { createFileRoute, Link } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { Icon } from "../components/icons";
import { StandIn } from "../pages/StandIn";

// A stand-in until the Reading page is built (phase 19, pick 2a). The pages that belong to it
// have their links here until it gives them a place: the Daily Log (phase 27), Volumes (phase 45),
// the Reading Queue (phase 43), Journey (phase 49), Stats (phase 52).
const links = [
  { to: "/journey", label: "Journey", icon: "history" },
  { to: "/stats", label: "Stats", icon: "stats" },
  { to: "/queue", label: "Reading Queue", icon: "queue" },
  { to: "/volumes", label: "Volumes", icon: "side-content" },
  { to: "/daily-log", label: "Daily Log", icon: "table" },
] as const;

export const Route = createFileRoute("/reading")({
  beforeLoad: requireSignIn,
  staticData: { title: "Reading" },
  component: () => (
    <div className="space-y-6">
      <StandIn title="Reading">Your reading at a glance will live here.</StandIn>
      <ul className="flex flex-wrap gap-x-8 gap-y-2">
        {links.map((link) => (
          <li key={link.to}>
            <Link
              to={link.to}
              className="inline-flex min-h-11 items-center gap-2 text-action-ink underline underline-offset-4"
            >
              <Icon name={link.icon} size={20} />
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  ),
});
