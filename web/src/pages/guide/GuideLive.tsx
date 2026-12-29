import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { guideQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import { sceneFrom } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { cameFrom, type GuideSearch } from "./address";
import { GuidePage } from "./GuidePage";

/**
 * How it's calculated on the server's answer (phase 65): `GET /views/guide`. Offline, the last copy
 * kept on the device shows with "As of …". The topic is the address's part after `#`.
 */
export function GuideLive({ search }: { search: GuideSearch }) {
  const navigate = useNavigate();
  const router = useRouter();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const query = useQuery(guideQuery);
  const asOf = useAsOf(guideQuery.queryKey);
  const { hash, state } = useRouterState({ select: (s) => s.location });
  const from = cameFrom(search.from);
  const plate = from === undefined ? undefined : (state.guidePlate ?? hash);
  const openedAt = state.guideOpenedAt ?? state.__TSR_index;

  const onTopic = useCallback(
    (id: string, step = false) => {
      void navigate({
        to: "/guide",
        search: true,
        hash: id,
        state: { guidePlate: plate, guideOpenedAt: openedAt },
        replace: !step,
        resetScroll: false,
        hashScrollIntoView: false,
      });
    },
    [navigate, plate, openedAt],
  );
  return (
    <GuidePage
      scene={scene}
      status={query.data !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={query.data}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      topic={hash}
      plate={plate}
      from={from}
      onTopic={onTopic}
      onBack={() => {
        // Right back to where the icon was pressed; opened by its address alone, to the page.
        const back = state.__TSR_index - openedAt + 1;
        if (openedAt > 0) router.history.go(-back);
        else if (from !== undefined) void navigate({ to: from.to });
      }}
      onRetry={() => void query.refetch()}
    />
  );
}
