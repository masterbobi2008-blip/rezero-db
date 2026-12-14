import { useQuery } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { sessionQuery } from "../api/queries";
import type { RouterContext } from "../auth/guard";
import { useGlobalCrash } from "../crash/global";
import { WindowCrash } from "../crash/RouteCrash";

export const Route = createRootRouteWithContext<RouterContext>()({ component: Root });

/** The frame every page sits in: a plain header until the app shell (phase 19). */
function Root() {
  const crash = useGlobalCrash();
  const session = useQuery(sessionQuery);
  // The design concepts (phase 14 to 16), the token page (phase 17) and the components page
  // (phase 18) draw their own full-width frame.
  const concept = useRouterState({
    select: (s) =>
      s.location.pathname.startsWith("/concept/") ||
      s.location.pathname === "/dev/tokens" ||
      s.location.pathname === "/dev/components",
  });
  if (concept) {
    return (
      <main id="main">
        {crash !== null && (crash.kind === "script" || crash.kind === "promise") ? (
          <WindowCrash error={crash.error} kind={crash.kind} />
        ) : (
          <Outlet />
        )}
      </main>
    );
  }
  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-16">
      <header className="flex min-h-14 items-center justify-between border-b border-line">
        <Link to="/" className="text-lg font-medium">
          Re:Zero DB
        </Link>
        {/* Until the app shell (phase 19): a plain link, shown when signed in. */}
        {session.data != null && (
          <Link
            to="/account"
            className="flex min-h-11 items-center px-2 underline underline-offset-4"
          >
            Account
          </Link>
        )}
      </header>
      <main id="main" className="pt-10">
        {crash !== null && (crash.kind === "script" || crash.kind === "promise") ? (
          <WindowCrash error={crash.error} kind={crash.kind} />
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}
