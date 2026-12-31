import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useRouter } from "@tanstack/react-router";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { volumeQuery } from "../../api/page-queries";
import { formatWhole } from "../../format/format";
import { isNetworkFailure, useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { useDocumentTitle } from "../../shell/title";
import { NotFound } from "../NotFound";
import {
  addVolumeToQueue,
  moveStory,
  removeCover,
  saveVolume,
  setCover,
  setCoverLink,
} from "./actions";
import { VolumePage, type VolumePageProps } from "./Volume";

/**
 * One volume's page on the server's answer (phase 45): `GET /views/volumes/{number}`. From book to
 * book the page before stays until the next one has come, so the shelf never leaves.
 */
export function VolumeLive({ number, scene }: { number: number; scene: SceneKey }) {
  const options = volumeQuery(number);
  const query = useQuery({ ...options, placeholderData: keepPreviousData });
  if (query.error instanceof ApiProblem && query.error.status === 404) return <NoVolume />;
  return <Shown number={number} scene={scene} query={query} />;
}

/** A volume that isn't there: the app's own Page not found, inside the band layout's width. */
export function NoVolume() {
  return (
    <div className="mx-auto w-[min(1264px,calc(100%-2.5rem))] py-8">
      <NotFound />
    </div>
  );
}

function Shown({
  number,
  scene,
  query,
}: {
  number: number;
  scene: SceneKey;
  query: {
    data: VolumePageProps["view"];
    error: Error | null;
    isError: boolean;
    refetch: () => Promise<unknown>;
  };
}) {
  useSceneOnRoot(scene);
  useDocumentTitle(`Volume ${formatWhole(number)}`);
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  const asOf = useAsOf(volumeQuery(number).queryKey);
  const fromVolumes = useLocation({ select: (l) => l.state.fromVolumes === true });
  const editNow = useLocation({ select: (l) => l.state.editVolume === true });
  const view = query.data;

  let status: VolumePageProps["status"] = "loading";
  if (view !== undefined) status = "ready";
  else if (query.isError) status = isNetworkFailure(query.error) ? "no-copy" : "failed";
  // Until the next volume has come, the page is still the one before.
  const shown = view?.number ?? number;

  return (
    <VolumePage
      scene={scene}
      number={shown}
      status={status}
      view={view}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      onRetry={() => void query.refetch()}
      onAll={() => {
        // Opened from the overview, "back" is the overview as it was left.
        if (fromVolumes && router.history.canGoBack()) router.history.back();
        else void router.navigate({ to: "/volumes" });
      }}
      onVolume={(to) =>
        void router.navigate({
          to: "/volumes/$number",
          params: { number: String(to) },
          replace: true,
          resetScroll: false,
          state: true,
        })
      }
      onLog={() => void router.navigate({ to: "/log", search: { volume: String(shown) } })}
      onQueue={() => addVolumeToQueue(client, shown)}
      editNow={editNow}
      onChapters={() =>
        void router.navigate({
          to: "/volumes/$number/chapters",
          params: { number: String(shown) },
          state: { chapters: {} },
        })
      }
      cover={{
        onSet: (file) => setCover(client, shown, file),
        onLink: (url) => setCoverLink(client, shown, url),
        onRemove: () => removeCover(client, shown),
      }}
      onSave={(start, values) => saveVolume(client, shown, start, values)}
      onMove={async (story, from, to) =>
        (await moveStory(client, shown, story, from, to)).kind === "saved"
      }
    />
  );
}
