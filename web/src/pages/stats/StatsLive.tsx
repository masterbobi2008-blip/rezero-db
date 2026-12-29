import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { statsQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import { sceneFrom } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import type { StatsSearch } from "./address";
import { StatsPage } from "./Stats";

/**
 * Stats on the server's answer (phase 52): `GET /views/stats`. Offline, the last copy kept on the
 * device shows with "As of …".
 */
export function StatsLive({ search }: { search: StatsSearch }) {
  const navigate = useNavigate();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const query = useQuery(statsQuery);
  const asOf = useAsOf(statsQuery.queryKey);
  return (
    <StatsPage
      scene={scene}
      status={query.data !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={query.data}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      search={search}
      onChange={(next, step = false) => {
        void navigate({
          to: "/stats",
          search: (was) => ({ ...was, ...next }) as StatsSearch,
          replace: !step,
          resetScroll: false,
        });
      }}
      onRetry={() => void query.refetch()}
    />
  );
}
