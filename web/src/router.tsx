import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { ApiProblem } from "./api/client";
import { RouteCrash } from "./crash/RouteCrash";
import { NotFound } from "./pages/NotFound";
import { routeTree } from "./routeTree.gen";
import { getEffectiveMotion } from "./shell/prefs";
import { pageTransitionTypes } from "./shell/transitions";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A problem the API answered won't change by asking again at once;
      // a dropped connection may.
      retry: (count, error) => !(error instanceof ApiProblem) && count < 2,
    },
  },
});

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultErrorComponent: RouteCrash,
  defaultNotFoundComponent: NotFound,
  scrollRestoration: true,
  // Every page change is a view transition (phase 19, D10 G3), unless the motion
  // level is Off or the device asks for less motion: the level is read when the
  // page changes. A link may name its own types (concept 3's do).
  defaultViewTransition: {
    types: (change) => pageTransitionTypes(change, getEffectiveMotion()),
  },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
  /** What a route may say about itself (NAV-8): its page title, in generic words. */
  interface StaticDataRouteOption {
    title?: string;
    /**
     * A page that draws its own width and a scene band under the top bar (Log reading,
     * phase 24): the shell gives it the room, drops the round Log button and, in the
     * installed app, the bars (the page has its own Save bar).
     * `band` (the Daily Log, phase 27): the same room and band, but the round Log button
     * and the bottom bar stay; in the installed app on a phone there is no top bar.
     */
    layout?: "log" | "band";
    /** No round Log button on a wide screen: the page has its own (the Story page, phase 33). */
    hideWideLog?: boolean;
    /** A form with a Save bar of its own (phase 36): no Log button, and in the installed app on a
     * phone no bottom bar. */
    saveBar?: boolean;
  }
}
