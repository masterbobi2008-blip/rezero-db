import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { sideContentQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import { sceneFrom, type SceneKey } from "../../scenes/scenes";
import { saveDensity } from "../settings/saves";
import type { SideSearch } from "./filter";
import { followAccount } from "./prefs";
import { SideContentPage } from "./SideContent";

/**
 * The Side content list on the server's answer (phase 32): `GET /views/side-content`, the whole
 * list at once. The page matches and counts the rows itself (Bobi's pick 9B), so a filter never
 * waits for the network. Offline, the last copy kept on the device shows with "As of …".
 */
export function SideContentLive({ search }: { search: SideSearch }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const query = useQuery(sideContentQuery);
  const asOf = useAsOf(sideContentQuery.queryKey);
  const view = query.data;

  return (
    <SideContentPage
      scene={scene}
      status={view !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={view}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      search={search}
      onSearch={(next, replace) => {
        // The page's own navigation: the same page, so no page transition and no jump to the top.
        void navigate({
          to: "/side-content",
          search: { ...next, scene: search.scene },
          replace: replace === true,
          resetScroll: false,
        });
      }}
      onDensity={(density) => {
        // Saved in the background; offline this device remembers it, as `storeView` just did.
        void saveDensity(client, density).then(followAccount, () => undefined);
      }}
      onRetry={() => void query.refetch()}
    />
  );
}

/** The scene sets the deck's colours, as on Home and the Daily Log. */
function useSceneOnRoot(scene: SceneKey) {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.getAttribute("data-scene");
    root.setAttribute("data-scene", scene);
    return () => {
      if (before === null) root.removeAttribute("data-scene");
      else root.setAttribute("data-scene", before);
    };
  }, [scene]);
}
