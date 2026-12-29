import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { rankingsQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import { sceneFrom } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import type { RankSearch } from "./rank";
import { RankingsPage } from "./Rankings";

/**
 * Rankings on the server's answer (phase 41): `GET /views/rankings`, the whole list at once, so a
 * filter never waits for the network. Offline, the last copy kept on the device shows with
 * "As of …".
 */
export function RankingsLive({ search }: { search: RankSearch }) {
  const navigate = useNavigate();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const query = useQuery(rankingsQuery);
  const asOf = useAsOf(rankingsQuery.queryKey);
  const view = query.data;

  return (
    <RankingsPage
      scene={scene}
      status={view !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={view}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      search={search}
      onSearch={(next) => {
        void navigate({
          to: "/rankings",
          search: { ...next, scene: search.scene },
          resetScroll: false,
        });
      }}
      onRetry={() => void query.refetch()}
    />
  );
}
