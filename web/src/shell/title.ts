import { useMatches } from "@tanstack/react-router";
import { useEffect } from "react";

// Page titles (NAV-8, phase 19). Every route names itself with `staticData.title`
// ("Reading"), and the shell writes "Reading · Re:Zero DB" into the tab. A title
// is made of generic words only, never a name from the story: a page for a thing
// the reader may not have met yet is titled by its kind ("Character"), not its name.

export const appName = "Re:Zero DB";

export function titleFor(page: string | undefined): string {
  return page === undefined || page === "" ? appName : `${page} · ${appName}`;
}

/** What the route says, and what a page says instead of it (a volume's number, "not found"). */
let ofRoute: string | undefined;
let ofPage: string | undefined;

function write(): void {
  const page = ofPage ?? ofRoute;
  if (page !== undefined) document.title = titleFor(page);
}

/**
 * Sets the tab's title now, over the route's own, while the page is shown: one no route names
 * ("not found"), or one that says which it is ("Volume 6").
 */
export function useDocumentTitle(page: string): void {
  useEffect(() => {
    ofPage = page;
    write();
    return () => {
      ofPage = undefined;
      write();
    };
  }, [page]);
}

/** The deepest matched route's own title goes into the tab. Called once, by the root. */
export function useRouteTitle(): void {
  const page = useMatches({
    select: (matches) =>
      matches.findLast((m) => m.staticData.title !== undefined)?.staticData.title,
  });
  useEffect(() => {
    ofRoute = page;
    write();
  }, [page]);
}
