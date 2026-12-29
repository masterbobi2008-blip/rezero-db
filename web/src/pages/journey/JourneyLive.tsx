import { useQuery } from "@tanstack/react-query";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { journeyQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { JourneyPage } from "./Journey";

/**
 * Journey on the server's answer (phase 49): `GET /views/journey`. Offline, the last copy kept on
 * the device shows with "As of …".
 */
export function JourneyLive({
  scene,
  open,
  day,
}: {
  scene: SceneKey;
  open: string | undefined;
  day: number | undefined;
}) {
  useSceneOnRoot(scene);
  const online = useOnline();
  const query = useQuery(journeyQuery);
  const asOf = useAsOf(journeyQuery.queryKey);
  return (
    <JourneyPage
      scene={scene}
      open={open}
      day={day}
      status={query.data !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={query.data}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      onRetry={() => void query.refetch()}
    />
  );
}
