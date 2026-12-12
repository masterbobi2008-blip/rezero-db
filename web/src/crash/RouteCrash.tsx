import { useRouterState, type ErrorComponentProps } from "@tanstack/react-router";
import { CrashPanel } from "./CrashPanel";
import { useCrash } from "./useCrash";

/**
 * Every route's error boundary (the router's default): a page that fails to
 * draw or load shows the crash panel. The router clears it on the next
 * navigation.
 */
export function RouteCrash({ error }: ErrorComponentProps) {
  const routeId = useRouterState({ select: (s) => s.matches.at(-1)?.routeId });
  return <CrashPanel crash={useCrash(error, "render", routeId)} />;
}

/** A crash caught outside React (global.ts), shown in place of the page. */
export function WindowCrash({ error, kind }: { error: unknown; kind: "script" | "promise" }) {
  const routeId = useRouterState({ select: (s) => s.matches.at(-1)?.routeId });
  return <CrashPanel crash={useCrash(error, kind, routeId)} />;
}
