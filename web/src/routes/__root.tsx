import { createRootRouteWithContext, Outlet, useRouterState } from "@tanstack/react-router";
import type { RouterContext } from "../auth/guard";
import { useGlobalCrash } from "../crash/global";
import { WindowCrash } from "../crash/RouteCrash";
import { AppShell } from "../shell/AppShell";
import { useRouteTitle } from "../shell/title";

export const Route = createRootRouteWithContext<RouterContext>()({ component: Root });

/** Pages that draw their own full-width layout: the token page and the components page (phase 17, 18). */
const widePages = ["/dev/tokens", "/dev/components"];

/**
 * The frame every page sits in. The design concept (phases 14 to 16.1) keeps its own
 * floating header; every other page, the developer pages included, sits in the app
 * shell (phase 19): skip link, top bar, `main`, the bottom bar or the Log button.
 */
function Root() {
  const crash = useGlobalCrash();
  useRouteTitle();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const concept = pathname.startsWith("/concept/");
  const content =
    crash !== null && (crash.kind === "script" || crash.kind === "promise") ? (
      <WindowCrash error={crash.error} kind={crash.kind} />
    ) : (
      <Outlet />
    );
  return concept ? (
    <main id="main">{content}</main>
  ) : (
    <AppShell wide={widePages.includes(pathname)}>{content}</AppShell>
  );
}
