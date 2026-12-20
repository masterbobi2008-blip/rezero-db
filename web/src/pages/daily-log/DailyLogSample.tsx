import { useEffect, useMemo, useRef, useState } from "react";
import { Select } from "../../components/Select";
import { snackbar } from "../../components/Snackbar";
import { useOnline } from "../../outbox/connection";
import { sceneKeys, sceneName, type SceneKey } from "../concept3/scenes";
import { DailyLogPage } from "./DailyLog";
import type { DeviceRow } from "./model";
import {
  deletedInSample,
  deviceRows,
  items,
  keptAt,
  sampleErrorId,
  sessions,
  stateKeys,
  stateLabels,
  todaysSession,
  trashed,
  winterSessions,
  type SampleSession,
  type StateKey,
} from "./sample";
import { buildSource } from "./stand-in";

// The Daily Log with made-up samples (phase 27): nothing is saved. A dashed strip at the top
// says so and holds the State switch (Bobi's ten states, plus "After January" for the
// calendar's half-year rows) and the Scene switch, both kept in the address. Delete, Undo and
// Restore change only the sample, in memory; phase 28 puts the server behind the same page.

export interface DailyLogSampleProps {
  state: StateKey;
  scene: SceneKey;
  onState: (state: StateKey) => void;
  onScene: (scene: SceneKey) => void;
}

/** How long the delete snackbar stays: longer than usual, because it can be undone (picks). */
const undoTime = 10_000;

const firstDay = "2026-07-01";

export function DailyLogSample({ state, scene, onState, onScene }: DailyLogSampleProps) {
  // A new state starts the sample over.
  return <SampleRun key={state} state={state} scene={scene} onState={onState} onScene={onScene} />;
}

function SampleRun({ state, scene, onState, onScene }: DailyLogSampleProps) {
  useSceneOnRoot(scene);
  const online = useOnline();
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(
    new Set(state === "deleted" ? [deletedInSample] : []),
  );
  const [deletedOn, setDeletedOn] = useState<Readonly<Record<string, string>>>({});
  const [restored, setRestored] = useState<ReadonlySet<string>>(new Set());
  const [discarded, setDiscarded] = useState<ReadonlySet<string>>(new Set());

  const today =
    state === "first-day" ? firstDay : state === "after-january" ? "2027-01-20" : "2026-12-19";
  const source = useMemo(() => {
    const base: readonly SampleSession[] =
      state === "first-day"
        ? []
        : state === "logged"
          ? [...sessions, todaysSession]
          : state === "after-january"
            ? [...sessions, ...winterSessions]
            : sessions;
    const all = [
      ...base,
      ...trashed.filter((t) => restored.has(t.session.id)).map((t) => t.session),
    ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const live = all.filter((s) => !deleted.has(s.id));
    const trash = [
      ...all
        .filter((s) => deleted.has(s.id))
        .map((s) => ({ session: s, deletedOn: deletedOn[s.id] ?? "2026-12-19" })),
      ...(state === "first-day" ? [] : trashed.filter((t) => !restored.has(t.session.id))),
    ];
    return buildSource({ today, firstDay, items, sessions: live, trash });
  }, [deleted, deletedOn, restored, state, today]);

  const undo = (id: string) => {
    setDeleted((d) => {
      const next = new Set(d);
      next.delete(id);
      return next;
    });
  };

  const deleteOne = (id: string) => {
    setDeleted((d) => new Set([...d, id]));
    setDeletedOn((d) => ({ ...d, [id]: today }));
    snackbar.success(
      "Session deleted",
      {
        label: "Undo",
        onPress: () => {
          undo(id);
        },
      },
      undoTime,
    );
  };

  // State 5 opens just after a delete: the snackbar with Undo is showing.
  const told = useRef(false);
  useEffect(() => {
    if (state !== "deleted" || told.current) return;
    told.current = true;
    snackbar.success(
      "Session deleted",
      {
        label: "Undo",
        onPress: () => {
          undo(deletedInSample);
        },
      },
      undoTime,
    );
  }, [state]);

  const rows: DeviceRow[] =
    state === "device" ? deviceRows.filter((r) => !discarded.has(r.key)) : [];

  return (
    <DailyLogPage
      scene={scene}
      status={state === "loading" ? "loading" : state === "failed" ? "failed" : "ready"}
      source={source}
      offline={state === "offline" || !online}
      asOf={state === "offline" ? keptAt : undefined}
      errorId={state === "failed" ? sampleErrorId : undefined}
      deviceRows={rows}
      startTrashOpen={state === "trash"}
      startOpenMonth={state === "older-month" ? "2026-11" : undefined}
      sampleStrip={<SampleStrip state={state} scene={scene} onState={onState} onScene={onScene} />}
      onRetry={() => {
        onState("normal");
      }}
      onEdit={() => {
        snackbar.success("Sample data: in the app this opens the session’s edit page.");
      }}
      onDelete={(session) => {
        deleteOne(session.id);
      }}
      onRestore={(id) => {
        if (deleted.has(id)) undo(id);
        else setRestored((r) => new Set([...r, id]));
        snackbar.success("Session restored");
      }}
      onFix={() => {
        snackbar.success("Sample data: in the app Fix it opens these pages on Log reading.");
      }}
      onDiscard={(key) => {
        setDiscarded((d) => new Set([...d, key]));
      }}
    />
  );
}

function SampleStrip({ state, scene, onState, onScene }: DailyLogSampleProps) {
  return (
    <section aria-label="Sample data" className="dl-sample">
      <p className="mr-auto self-center text-label text-text-2">
        Sample data: nothing is saved. Made-up books and made-up days.
      </p>
      <div className="w-64 max-[700px]:w-full">
        <Select
          label="State"
          options={stateKeys.map((k) => ({ id: k, label: stateLabels[k] }))}
          value={state}
          onChange={(id) => {
            const next = stateKeys.find((k) => k === id);
            if (next !== undefined) onState(next);
          }}
        />
      </div>
      <div className="w-56 max-[700px]:w-full">
        <Select
          label="Scene"
          options={sceneKeys.map((k) => ({ id: k, label: sceneName(k) }))}
          value={scene}
          onChange={(id) => {
            const next = sceneKeys.find((k) => k === id);
            if (next !== undefined) onScene(next);
          }}
        />
      </div>
    </section>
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
