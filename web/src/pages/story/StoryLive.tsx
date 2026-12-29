import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { confirmStory } from "../../api/calls";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { storyQuery } from "../../api/page-queries";
import { snackbar } from "../../components/Snackbar";
import { isNetworkFailure, useOnline } from "../../outbox/connection";
import { sceneFrom, type SceneKey } from "../../scenes/scenes";
import { addItem } from "../queue/actions";
import { cameFrom } from "../side-content/comingBack";
import { removeStory } from "./actions";
import {
  attachFile,
  isMissing,
  MediaRefused,
  removeCover,
  removeFile,
  setCover,
  setCoverFromLink,
} from "./media";
import { storyOf } from "./model";
import type { StorySearch } from "./search";
import { StoryPage, type ConfirmState, type StoryPageProps } from "./StoryPage";

/** How long "Entry confirmed" stays before the bar goes. */
const confirmedTime = 2000;

/**
 * A side story's page on the server's answer (phase 34): `GET /views/stories/{id}`, every word
 * and number ready to show. Offline, the last copy kept on the device shows with "As of …".
 */
export function StoryLive({ id, search }: { id: string; search: StorySearch }) {
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  const scene = sceneFrom(search.scene);
  useSceneOnRoot(scene);
  const options = storyQuery(id);
  const query = useQuery(options);
  const asOf = useAsOf(options.queryKey);
  const view = query.data;
  const offline = !online || asOf !== undefined;

  const [confirm, setConfirm] = useState<ConfirmState>("idle");
  useEffect(() => {
    if (confirm !== "done") return;
    const timer = window.setTimeout(() => {
      setConfirm("gone");
    }, confirmedTime);
    return () => {
      window.clearTimeout(timer);
    };
  }, [confirm]);
  const onConfirm = async () => {
    if (view === undefined) return;
    setConfirm("saving");
    try {
      const result = await confirmStory(id, view.version);
      if (result.kind === "saved") {
        setConfirm("done");
      } else {
        setConfirm("idle");
        snackbar.error(
          result.words ?? "This story was changed somewhere else. Check it, then confirm again.",
        );
      }
      await client.invalidateQueries({ queryKey: ["views"] });
    } catch {
      setConfirm("failed");
      // Asking for the story again tells whether the server can be reached after all.
      void query.refetch();
    }
  };

  const [busy, setBusy] = useState<StoryPageProps["media"]["busy"]>();
  // One change at a time; the page's own words for a success, the server's for a refusal.
  const change = async (
    what: NonNullable<StoryPageProps["media"]["busy"]>,
    work: () => Promise<void>,
    done: string,
    failed: string,
    focus?: string,
  ) => {
    setBusy(what);
    try {
      await work();
      await client.invalidateQueries({ queryKey: ["views"] });
      snackbar.success(done);
      // The button that was pressed may be gone: the focus goes to its part's heading.
      if (focus !== undefined) document.getElementById(focus)?.focus({ preventScroll: true });
    } catch (error) {
      snackbar.error(error instanceof MediaRefused ? error.message : failed);
    } finally {
      setBusy(undefined);
    }
  };

  const files = view?.page.files ?? [];
  const checks = useQueries({
    queries: files.map((file) => ({
      queryKey: ["media-status", file.id],
      queryFn: () => isMissing(file.id),
      retry: false,
    })),
  });
  const missing = new Set(files.filter((_, i) => checks[i]?.data === true).map((f) => f.id));

  const media: StoryPageProps["media"] = {
    busy,
    missing,
    onSetCover: (file) =>
      void change(
        "cover",
        () => setCover(id, file),
        "Cover set",
        "Couldn't set the cover. Check your connection and try again.",
      ),
    onCoverLink: async (url) => {
      setBusy("cover");
      try {
        await setCoverFromLink(id, url);
        await client.invalidateQueries({ queryKey: ["views"] });
        snackbar.success("Cover set");
        return undefined;
      } catch (error) {
        return error instanceof MediaRefused
          ? error.message
          : "Couldn't set the cover. Check your connection and try again.";
      } finally {
        setBusy(undefined);
      }
    },
    onRemoveCover: () =>
      void change(
        "removing",
        () => removeCover(id),
        "Cover removed",
        "Couldn't remove the cover. Check your connection and try again.",
        "st-about",
      ),
    onAttach: (file) =>
      void change(
        "attach",
        () => attachFile(id, file),
        "File attached",
        "Couldn't attach the file. Check your connection and try again.",
      ),
    onRemoveFile: (fileID) =>
      void change(
        "removing",
        () => removeFile(id, fileID),
        "File removed",
        "Couldn't remove the file. Check your connection and try again.",
        "st-files",
      ),
  };

  const toList = () => router.navigate({ to: "/side-content" });
  const deleting = useRef(false);
  const onDelete = async () => {
    if (view === undefined || deleting.current) return;
    deleting.current = true;
    await removeStory(client, id, view.version, {
      toList,
      open: () => router.navigate({ to: "/side-content/$id", params: { id } }),
    });
    deleting.current = false;
  };

  const notFound = query.error instanceof ApiProblem && query.error.status === 404;
  let status: StoryPageProps["status"] = "loading";
  if (notFound) status = "not-found";
  else if (view !== undefined) status = "ready";
  else if (query.isError) status = isNetworkFailure(query.error) ? "no-copy" : "failed";

  return (
    <StoryPage
      scene={scene}
      status={status}
      story={status === "ready" && view !== undefined ? storyOf(view) : undefined}
      offline={offline}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      tab={search.tab ?? "reading"}
      onTab={(tab) => {
        // The same page: no page transition and no jump to the top.
        void router.navigate({
          to: "/side-content/$id",
          params: { id },
          search: { ...search, tab: tab === "reading" ? undefined : tab },
          replace: true,
          resetScroll: false,
        });
      }}
      confirm={confirm}
      onConfirm={() => void onConfirm()}
      onDelete={() => void onDelete()}
      onRetry={() => void query.refetch()}
      backTo={cameFrom() === "rankings" ? "Rankings" : "Side content"}
      onBack={() => {
        // From the list, "back" is the list as it was left; else it is the list from the top.
        if (cameFrom() !== null && router.history.canGoBack()) router.history.back();
        else void toList();
      }}
      onList={() => void toList()}
      onQueue={() => void addItem(client, null, { story: id }, () => undefined)}
      onLog={() =>
        void router.navigate({ to: "/log", search: { story: id, from: `/side-content/${id}` } })
      }
      onChapters={(chapters) =>
        void router.navigate({
          to: "/side-content/$id/chapters",
          params: { id },
          state: { chapters },
        })
      }
      onEdit={() => void router.navigate({ to: "/side-content/$id/edit", params: { id } })}
      media={media}
    />
  );
}

/** The scene sets the deck's colours, as on Home and the Side content list. */
function useSceneOnRoot(scene: SceneKey) {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.getAttribute("data-scene");
    root.setAttribute("data-scene", scene);
    return () => {
      if (before === null) root.removeAttribute("data-scene");
      else root.setAttribute("data-scene", before);
    };
  }, [scene]);
}
