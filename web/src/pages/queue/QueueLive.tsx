import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { queueQuery, seeQueue } from "../../api/queries";
import { useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { useDocumentTitle } from "../../shell/title";
import { withMoves } from "./model";
import { useMoves } from "./moves";
import { QueuePage } from "./Queue";

/** The Reading Queue on the server's answer (phase 43): `GET /views/queue`. */
export function QueueLive({ scene, open }: { scene: SceneKey; open: string | undefined }) {
  useSceneOnRoot(scene);
  const navigate = useNavigate();
  const query = useQuery(queueQuery);
  const online = useOnline();
  const asOf = useAsOf(queueQuery.queryKey);
  const moves = useMoves();
  const answer = query.data;
  const offline = !online || asOf !== undefined;
  const view = useMemo(
    () => (answer === undefined ? undefined : withMoves(answer, moves, offline)),
    [answer, moves, offline],
  );

  // Only while the page is open does the next answer say what another device did.
  const seen = answer?.seen;
  useEffect(() => {
    seeQueue(seen);
    return () => {
      seeQueue(undefined);
    };
  }, [seen]);

  const finish = view?.finish;
  useDocumentTitle(finish === undefined ? "Reading Queue" : `${finish} · Reading Queue`);

  return (
    <QueuePage
      scene={scene}
      status={answer !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      answer={answer}
      view={view}
      offline={offline}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      open={open}
      onOpen={(id) =>
        void navigate({
          to: "/queue",
          search: (now) => ({ ...now, open: id }),
          replace: true,
          resetScroll: false,
        })
      }
      onRetry={() => void query.refetch()}
      onLog={(item) =>
        void navigate({
          to: "/log",
          search:
            item.work !== undefined
              ? { story: item.work }
              : item.volume !== undefined
                ? { volume: String(item.volume) }
                : {},
        })
      }
    />
  );
}
