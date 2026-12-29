import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { campsQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import { sceneFrom } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { CampsPage, type CampsSearch } from "./CampsPage";

/**
 * Camps on the server's answer (phase 58): `GET /views/camps`. Offline, the last copy kept on the
 * device shows with "As of …".
 */
export function CampsLive({ search }: { search: CampsSearch }) {
  const navigate = useNavigate();
  const router = useRouter();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const query = useQuery(campsQuery);
  const asOf = useAsOf(campsQuery.queryKey);
  const change = (next: CampsSearch, step = false) => {
    void navigate({
      to: "/camps",
      search: (was) => ({ ...was, ...next }) as CampsSearch,
      replace: !step,
      resetScroll: false,
    });
  };
  return (
    <CampsPage
      scene={scene}
      status={query.data !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={query.data}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      search={search}
      onChange={change}
      onClosed={(step) => {
        if (step) router.history.back();
        else change({ open: undefined, stories: undefined });
      }}
      onRetry={() => void query.refetch()}
      onSideContent={() => void navigate({ to: "/side-content" })}
    />
  );
}
