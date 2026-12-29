import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { rubricQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import { sceneFrom } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import type { RubricSearch } from "./address";
import { RubricPage } from "./RubricPage";

/**
 * Rubric on the server's answer (phase 60): `GET /views/rubric`. Offline, the last copy kept on the
 * device shows with "As of …".
 */
export function RubricLive({ search }: { search: RubricSearch }) {
  const navigate = useNavigate();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const query = useQuery(rubricQuery);
  const asOf = useAsOf(rubricQuery.queryKey);
  return (
    <RubricPage
      scene={scene}
      status={query.data !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={query.data}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      search={search}
      onChange={(next, step = false) => {
        void navigate({
          to: "/rubric",
          search: (was) => ({ ...was, ...next }) as RubricSearch,
          replace: !step,
          resetScroll: false,
        });
      }}
      onRetry={() => void query.refetch()}
    />
  );
}
