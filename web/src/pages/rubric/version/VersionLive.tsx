import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate, useNavigate, useRouter } from "@tanstack/react-router";
import { useRef } from "react";
import { ApiProblem } from "../../../api/client";
import { dropView, useAsOf } from "../../../api/kept";
import { rubricVersionQuery } from "../../../api/page-queries";
import { snackbar } from "../../../components/Snackbar";
import { useOnline } from "../../../outbox/connection";
import { sceneFrom } from "../../../scenes/scenes";
import { useSceneOnRoot } from "../../../scenes/useSceneOnRoot";
import { useDocumentTitle } from "../../../shell/title";
import { NotFound } from "../../NotFound";
import { madeCurrent, refresh, refreshed } from "../saves";
import type { RubricVersionView } from "../../../api/calls";
import type { VersionSearch } from "./address";
import { VersionPage } from "./VersionPage";

/**
 * The page of one version on the server's answer (phase 63): `GET /views/rubric/{code}`. Offline,
 * the last copy kept on the device shows with "As of …". The Current version has Rubric itself.
 */
export function VersionLive({ code, search }: { code: string; search: VersionSearch }) {
  const navigate = useNavigate();
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const options = rubricVersionQuery(code);
  const query = useQuery(options);
  const asOf = useAsOf(options.queryKey);
  const view = query.data;
  useDocumentTitle(view?.card.code ?? code);
  // What opened by a step here (a story, a part's fields) closes with a step back.
  const stepped = useRef<"story" | "edit">(undefined);

  if (query.error instanceof ApiProblem && query.error.status === 404) {
    return (
      <div className="mx-auto w-[min(1264px,calc(100%-2.5rem))] py-8">
        <NotFound />
      </div>
    );
  }
  if (view?.card.status === "current") {
    return <Navigate to="/rubric" search={{ scene: search.scene }} replace />;
  }

  const toVersions = (replace = false) =>
    navigate({ to: "/rubric", search: { show: "versions", scene: search.scene }, replace });

  return (
    <VersionPage
      scene={scene}
      status={view !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      view={view}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      search={search}
      onChange={(next, step = false) => {
        const [only, ...more] = Object.keys(next) as ("story" | "edit")[];
        const closing = only !== undefined && more.length === 0 && next[only] === undefined;
        if (closing && stepped.current === only) {
          stepped.current = undefined;
          router.history.back();
          return;
        }
        if (step) stepped.current = next.edit === "yes" ? "edit" : "story";
        else if (!("story" in next) || next.story === undefined) stepped.current = undefined;
        void navigate({
          to: "/rubric/$code",
          params: { code },
          search: (was) => ({ ...was, ...next }) as VersionSearch,
          replace: !step,
          resetScroll: false,
        });
      }}
      onBack={() => void toVersions()}
      onRetry={() => void query.refetch()}
      onRefresh={() => refreshed<RubricVersionView>(client, options.queryKey)}
      onRate={(id) =>
        void navigate({
          to: "/side-content/$id/edit",
          params: { id },
          search: { rate: view?.card.code },
        })
      }
      onSaved={async (saved, what) => {
        if (what === "current" || what === "delete") {
          // First away from here: this version has no page of its own any more.
          await toVersions(true);
          client.removeQueries({ queryKey: options.queryKey });
          await dropView(options.queryKey);
          if (what === "current") {
            await madeCurrent(client, saved);
            return;
          }
        }
        snackbar.success(saved.message);
        await refresh(client);
      }}
    />
  );
}
