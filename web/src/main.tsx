import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { followReadingPosition } from "./api/cache";
import { watchForSignOut } from "./auth/watch";
import { clearGlobalCrash, installCrashListeners } from "./crash/global";
import { queryClient, router } from "./router";
import { startPrefs } from "./shell/prefs";
import { registerWorker } from "./sw/register";
import "./styles.css";

startPrefs(); // the motion level goes on the page's root before the first render
installCrashListeners();
router.subscribe("onResolved", clearGlobalCrash); // a new page clears the panel
followReadingPosition(queryClient);
registerWorker(); // the installable app's service worker (phase 20), built app only
// A session that ends mid-page leads to sign-in (phase 12).
watchForSignOut(queryClient, async () => {
  if (router.state.location.pathname === "/sign-in") return;
  await router.navigate({ to: "/sign-in", search: { why: "ended" } });
});

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
