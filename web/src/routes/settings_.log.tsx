import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { LogPage, type LogSearch } from "../pages/settings/Log";
import { defaultScene, readSceneSearch } from "../scenes/scenes";

/** A search of digits alone arrives as a number. */
const words = (q: unknown) =>
  (typeof q === "string" && q !== "") || typeof q === "number"
    ? String(q).slice(0, 100)
    : undefined;

// The app's own log (phase 68): what is searched, whether only problems show, and the open line.
export const Route = createFileRoute("/settings_/log")({
  beforeLoad: requireSignIn,
  staticData: { title: "Log", layout: "band", hideWideLog: true },
  validateSearch: (search: Record<string, unknown>): LogSearch => ({
    ...readSceneSearch(search),
    q: words(search.q),
    show: search.show === "problems" ? "problems" : undefined,
    open: typeof search.open === "string" ? search.open : undefined,
  }),
  component: LogRoute,
});

function LogRoute() {
  const search = Route.useSearch();
  return <LogPage search={search} scene={search.scene ?? defaultScene} />;
}
