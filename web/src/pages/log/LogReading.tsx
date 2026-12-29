import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { ApiProblem } from "../../api/client";
import { logViewQuery, readingSessionQuery } from "../../api/page-queries";
import { safeNext } from "../../auth/next";
import { Button } from "../../components/Button";
import { Loading, Skeleton } from "../../components/Skeleton";
import { useDocumentTitle } from "../../shell/title";
import type { SceneKey } from "../../scenes/scenes";
import { LoadFailed } from "../LoadFailed";
import { useFixing } from "./fix";
import { LogPage } from "./LogPage";
import type { LogForm } from "./model";

// Log reading's two entrances (phase 25): `/log` opens on the item logged most recently (or
// the one the address names) with its next page filled in; `/log/{id}/edit` opens a logged
// session. Both ask the server and show what it sends (`LogPage`).

export interface LogReadingProps {
  scene: SceneKey;
  /** Where Save and Cancel go back to (checked: the app's own paths only). */
  from: string | undefined;
  /** `?story=` or `?volume=`: the item to open on. */
  story?: string;
  volume?: string;
  /** `?fix=`: a session the server refused, opened again with its details (phase 26). */
  fix?: string;
}

export function LogReading({ scene, from, story, volume, fix }: LogReadingProps) {
  // The scene's palette colours the whole page, as it will once Settings picks the scene.
  useSceneOnRoot(scene);
  const query = logViewQuery(story, volume);
  const view = useQuery(query);
  const fixing = useFixing(fix);
  if (view.isPending || fixing.state === "loading") return <Opening />;
  if (view.isError)
    return (
      <Unavailable error={view.error} retry={() => void view.refetch()} route="/log" from={from} />
    );
  const start: LogForm =
    fixing.state === "found"
      ? fixing.form
      : {
          work: view.data.opening.work,
          from: view.data.opening.from,
          to: "",
          dateMode: "today",
          otherDate: "",
          reread: view.data.opening.reread,
          estimated: false,
          notes: "",
          otherTitle: "",
          otherPages: "",
        };
  return (
    <LogPage
      // A different opening item starts the page over.
      key={`${story ?? ""}|${volume ?? ""}|${fix ?? ""}`}
      scene={scene}
      from={from}
      day={view.data.day}
      start={start}
      startPreview={view.data.preview}
      groups={view.data.groups}
      fixing={fixing.state === "found" ? fix : undefined}
      asOfKey={query.queryKey}
    />
  );
}

export interface EditSessionProps {
  id: string;
  scene: SceneKey;
  from: string | undefined;
}

/** `/log/{id}/edit`: a logged session as it was saved, with "Save changes". */
export function EditSession({ id, scene, from }: EditSessionProps) {
  useSceneOnRoot(scene);
  const session = useQuery(readingSessionQuery(id));
  if (session.isPending) return <Opening />;
  if (session.isError)
    return (
      <Unavailable
        error={session.error}
        retry={() => void session.refetch()}
        route="/log/$id/edit"
        from={from}
      />
    );
  const s = session.data;
  const start: LogForm = {
    work: s.form.work,
    from: s.form.from,
    to: s.form.to,
    dateMode: s.form.dateMode,
    otherDate: s.form.otherDate,
    reread: s.form.reread,
    estimated: s.form.estimated,
    notes: s.form.notes,
    otherTitle: s.form.otherTitle,
    otherPages: s.form.otherPages,
  };
  return (
    <LogPage
      scene={scene}
      from={from}
      day={s.day}
      start={start}
      startPreview={s.preview}
      groups={[]}
      editing={{ id: s.id, version: s.version, heading: s.heading }}
    />
  );
}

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

/** While the opening answer comes: blocks shaped like the page. */
function Opening() {
  return (
    <div className="lg-wrap">
      <Loading label="Loading…">
        <Skeleton className="mt-8 h-9 w-56" />
        <Skeleton className="mt-6 h-20 w-full max-w-xl" />
        <Skeleton className="mt-6 h-14 w-full max-w-md" />
        <Skeleton className="mt-6 h-40 w-full" />
      </Loading>
    </div>
  );
}

/** A 404 is "not there" (the item or session isn't listed); anything else is the shared load failure. */
function Unavailable({
  error,
  retry,
  route,
  from,
}: {
  error: Error;
  retry: () => void;
  route: string;
  from: string | undefined;
}) {
  useDocumentTitle("Not found");
  const router = useRouter();
  if (error instanceof ApiProblem && error.status === 404) {
    return (
      <div className="lg-wrap">
        <section aria-labelledby="lg-missing" className="mt-8 space-y-4">
          <h1 id="lg-missing" className="font-serif text-title font-medium">
            Not found
          </h1>
          <p className="max-w-prose text-text-2">
            There is nothing to log there. It may have been removed, or it isn’t in your list yet.
          </p>
          <Button
            variant="primary"
            onPress={() => {
              router.history.push(safeNext(from));
            }}
          >
            Go back
          </Button>
        </section>
      </div>
    );
  }
  return (
    <div className="lg-wrap mt-8">
      <LoadFailed error={error} retry={retry} route={route} />
    </div>
  );
}
