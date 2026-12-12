import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { useGlobalCrash } from "../crash/global";
import { WindowCrash } from "../crash/RouteCrash";

export const Route = createRootRoute({ component: Root });

/** The frame every page sits in: a plain header until the app shell (phase 19). */
function Root() {
  const crash = useGlobalCrash();
  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-16">
      <header className="flex min-h-14 items-center border-b border-line">
        <Link to="/" className="text-lg font-semibold">
          Re:Zero DB
        </Link>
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
