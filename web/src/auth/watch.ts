// A session that ends mid-page (phase 12): any locked route answering 401
// means the cookie is gone (signed out on another device, "sign out
// everywhere", a year passed). The web app drops what it holds in memory and
// goes to sign-in, which says so. Afterwards the page it was on loads fresh.
import type { QueryClient } from "@tanstack/react-query";
import { onSignedOut } from "../api/client";
import { dropAllViews } from "../api/kept";
import { forgetAddresses } from "../components/addresses";
import { forgetMoves } from "../pages/queue/moves";

/**
 * Starts watching. `goToSignIn` shows the sign-in page ("You were signed out");
 * it must do nothing when that page is already open.
 */
export function watchForSignOut(client: QueryClient, goToSignIn: () => Promise<void>): void {
  let leaving = false;
  onSignedOut(() => {
    if (leaving) return;
    leaving = true;
    void (async () => {
      try {
        await goToSignIn(); // the page that was asking leaves first
        await forgetEverything(client);
      } finally {
        leaving = false;
      }
    })();
  });
}

/** Empties the memory cache and the device's copies: nothing kept for one session may show in the next. */
export async function forgetEverything(client: QueryClient): Promise<void> {
  await client.cancelQueries();
  forgetMoves(); // moves in the Reading Queue still waiting (phase 43)
  forgetAddresses(); // the pictures this device has (phase 78)
  await dropAllViews(); // and the copies kept on the device for offline (phase 26, D15)
  // Reset, not remove: a header still watching the session asks again.
  await client.resetQueries();
}
