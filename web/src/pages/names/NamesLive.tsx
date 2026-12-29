import { useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { hideName, type NamesView } from "../../api/calls";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { newOpId } from "../../api/opId";
import { useOnline } from "../../outbox/connection";
import { sceneFrom } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import type { NamesSearch } from "./address";
import { NamesPage } from "./NamesPage";
import { lost } from "./saving";
import type { NamesWords } from "./words";

/**
 * A page of names on the server's answer. Offline, the last copy kept on the device shows with
 * "As of …". After a save every other view that shows names is asked for again too (Side content,
 * the story page and form, Rankings).
 */
export function NamesLive<K extends readonly string[]>({
  words,
  options,
  search,
}: {
  words: NamesWords;
  options: UseQueryOptions<NamesView, Error, NamesView, K> & { queryKey: K };
  search: NamesSearch;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const query = useQuery(options);
  const asOf = useAsOf(options.queryKey);
  const change = (next: NamesSearch, step = false) => {
    void navigate({
      to: words.path,
      search: (was) => ({ ...was, ...next }) as NamesSearch,
      replace: !step,
      resetScroll: false,
    });
  };
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ["views"] });
    return client.getQueryState(options.queryKey)?.status === "success"
      ? client.getQueryData<NamesView>(options.queryKey)
      : undefined;
  };
  return (
    <NamesPage
      words={words}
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
      onRefresh={refresh}
      onHide={async (id, stamp, hidden) => {
        try {
          const result = await hideName(id, { opId: newOpId(), stamp, hidden });
          if (result.kind === "refused") {
            await refresh();
            return result.words;
          }
          if (result.kind === "invalid") return Object.values(result.problems)[0] ?? lost;
          await refresh();
          return result.data;
        } catch {
          return lost;
        }
      }}
    />
  );
}
