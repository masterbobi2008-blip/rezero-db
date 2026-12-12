// The sign-in guard (phase 12): a locked page asks who is signed in before
// it loads, and goes to sign-in when nobody is. The API checks every request
// anyway (D8): this only spares a page that would be answered 401.
import type { QueryClient } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { sessionQuery } from "../api/queries";

/** The router's context: what every route's `beforeLoad` can reach. */
export interface RouterContext {
  queryClient: QueryClient;
}

/** A locked route's `beforeLoad`. */
export async function requireSignIn({
  context,
  location,
}: {
  context: RouterContext;
  location: { pathname: string; href: string };
}): Promise<void> {
  const session = await context.queryClient.query(sessionQuery);
  if (session !== null) return;
  // Home is where sign-in goes anyway: no need to say so in the address.
  // The router catches a thrown redirect (its documented way); it is not an Error.
  // eslint-disable-next-line @typescript-eslint/only-throw-error
  throw redirect({
    to: "/sign-in",
    search: location.pathname === "/" ? {} : { next: location.href },
  });
}
