import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { ApiProblem } from "./api/client";
import { RouteCrash } from "./crash/RouteCrash";
import { NotFound } from "./pages/NotFound";
import { routeTree } from "./routeTree.gen";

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
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
