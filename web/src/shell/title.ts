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

/** Sets the tab's title now (used by a page that no route names, such as "not found"). */
export function useDocumentTitle(page: string): void {
  useEffect(() => {
    document.title = titleFor(page);
  }, [page]);
}

/** The deepest matched route's own title goes into the tab. Called once, by the root. */
export function useRouteTitle(): void {
  const page = useMatches({
    select: (matches) =>
      matches.findLast((m) => m.staticData.title !== undefined)?.staticData.title,
  });
  useEffect(() => {
    if (page !== undefined) document.title = titleFor(page);
  }, [page]);
}
