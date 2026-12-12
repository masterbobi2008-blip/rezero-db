import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { followReadingPosition } from "./api/cache";
import { clearGlobalCrash, installCrashListeners } from "./crash/global";
import { queryClient, router } from "./router";
import "./styles.css";

installCrashListeners();
router.subscribe("onResolved", clearGlobalCrash); // a new page clears the panel
followReadingPosition(queryClient);

const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
