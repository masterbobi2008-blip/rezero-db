import { useQuery } from "@tanstack/react-query";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { volumesQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { VolumesOverview } from "./Overview";

/**
 * The Volumes overview on the server's answer (phase 45): `GET /views/volumes`. Offline, the last
 * copy kept on the device shows with "As of …".
 */
export function VolumesLive({ scene }: { scene: SceneKey }) {
  useSceneOnRoot(scene);
  const online = useOnline();
  const query = useQuery(volumesQuery);
  const asOf = useAsOf(volumesQuery.queryKey);
  return (
    <VolumesOverview
      scene={scene}
      status={query.data !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={query.data}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      onRetry={() => void query.refetch()}
    />
  );
}
