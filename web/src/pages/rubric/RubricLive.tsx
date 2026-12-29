import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useRef } from "react";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { rubricQuery } from "../../api/page-queries";
import { snackbar } from "../../components/Snackbar";
import { useOnline } from "../../outbox/connection";
import { sceneFrom } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import type { RubricSearch } from "./address";
import { RubricPage } from "./RubricPage";
import { madeCurrent, refresh } from "./saves";

/**
 * Rubric on the server's answer (phase 60): `GET /views/rubric`. Offline, the last copy kept on the
 * device shows with "As of …".
 */
export function RubricLive({ search }: { search: RubricSearch }) {
  const navigate = useNavigate();
  const router = useRouter();
  // Opening a part's fields adds a step here, so closing them is a step back.
  const stepped = useRef(false);
  const client = useQueryClient();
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
        const closing = Object.keys(next).length === 1 && "edit" in next && next.edit === undefined;
        if (closing && stepped.current) {
          stepped.current = false;
          router.history.back();
          return;
        }
        stepped.current = step && next.edit === "yes";
        void navigate({
          to: "/rubric",
          search: (was) => ({ ...was, ...next }) as RubricSearch,
          replace: !step,
          resetScroll: false,
        });
      }}
      onRetry={() => void query.refetch()}
      onRefresh={() => refresh(client)}
      onSaved={async (saved, what) => {
        if (what === "current") {
          await madeCurrent(client, saved);
          return;
        }
        snackbar.success(saved.message);
        await refresh(client);
      }}
    />
  );
}
