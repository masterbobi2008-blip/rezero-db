import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { dailyLogQuery } from "../../api/page-queries";
import { useOnline } from "../../outbox/connection";
import { discard, refusedIn, useOutbox, waitingIn } from "../../outbox/queue";
import { entryDay, entryPages, refusalWords } from "../../outbox/words";
import type { SceneKey } from "../../scenes/scenes";
import { DailyLogPage } from "./DailyLog";
import type { DeviceRow } from "./model";
import { deleteSession, restoreSession } from "./trash";

// The Daily Log on the server's answers (phase 28): `GET /views/daily-log` for the strip, the
// calendar, the diary's first page and the Trash, and the diary's other pages from the page
// itself (`Diary.tsx`). It works nothing out. Offline, the last copy kept on the device shows
// with "As of …" and the actions that need the server are unavailable (phase 26, D15 N5).
// "On this device" is the outbox's own rows, never the server's.

export interface DailyLogLiveProps {
  scene: SceneKey;
  /** The day the address asks for. */
  day?: string;
}

export function DailyLogLive({ scene, day }: DailyLogLiveProps) {
  useSceneOnRoot(scene);
  const client = useQueryClient();
  const navigate = useNavigate();
  const online = useOnline();
  const query = useQuery(dailyLogQuery);
  const asOf = useAsOf(dailyLogQuery.queryKey);
  const outbox = useOutbox();

  const deviceRows = useMemo<DeviceRow[]>(
    () =>
      [...refusedIn(outbox), ...waitingIn(outbox)].map((entry) => ({
        key: entry.opId,
        title: entry.shown.title,
        range: entryPages(entry),
        day: entryDay(entry),
        status: entry.status === "refused" ? "refused" : "waiting",
        reason: entry.problem === undefined ? undefined : refusalWords(entry.problem),
      })),
    [outbox],
  );

  const view = query.data;
  const status = view !== undefined ? "ready" : query.isError ? "failed" : "loading";
  const errorId = query.error instanceof ApiProblem ? query.error.errorId : undefined;

  return (
    <DailyLogPage
      scene={scene}
      status={status}
      view={view}
      offline={!online || asOf !== undefined}
      asOf={asOf}
      errorId={errorId}
      deviceRows={deviceRows}
      startDay={day}
      onRetry={() => void query.refetch()}
      onEdit={(session) => {
        void navigate({
          to: "/log/$id/edit",
          params: { id: session.id },
          search: { from: "/daily-log" },
        });
      }}
      onDelete={async (session) => {
        await deleteSession(client, session.id, session.version);
      }}
      onRestore={(id) => {
        const item = view?.trash.items.find((i) => i.id === id);
        if (item !== undefined) void restoreSession(client, item.id, item.version);
      }}
      onFix={(key) => {
        void navigate({ to: "/log", search: { fix: key, from: "/daily-log" } });
      }}
      onDiscard={(key) => {
        void discard(key);
      }}
    />
  );
}

/** The scene's palette colours the whole page, as on Log reading. */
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
