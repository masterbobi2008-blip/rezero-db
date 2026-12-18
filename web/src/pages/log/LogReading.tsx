import { useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { safeNext } from "../../auth/next";
import { Icon } from "../../components/icons";
import { Select } from "../../components/Select";
import { snackbar } from "../../components/Snackbar";
import { formatLongDate } from "../../format/format";
import { useEffectiveMotion } from "../../shell/prefs";
import { useInstalledApp } from "../../shell/installed";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { sceneKeys, sceneName, type SceneKey } from "../concept3/scenes";
import { Band } from "./Band";
import { DateChips, MoreOptions, PagesFields, QuickButtons, LogField } from "./Fields";
import { ItemRow } from "./ItemPicker";
import "./log.css";
import type { LogForm } from "./model";
import { SaveBar } from "./SaveBar";
import {
  sampleContext,
  sampleFirstDay,
  sampleItems,
  sampleToday,
  stateKeys,
  stateLabels,
  stateStart,
  type StateKey,
} from "./sample";
import { SetCompleted } from "./SetCompleted";
import {
  findItem,
  formForItem,
  formForReread,
  itemList,
  previewSession,
  savedAnswer,
} from "./stand-in";
import { ThisSession } from "./ThisSession";
import { OpenEnded, Thread } from "./Thread";

// Log reading (phase 24, Bobi's picks in docs/design/log-reading-picks.md): a page, not a
// dialog. The form sits straight on the deck; a raised "This session" panel on the right
// shows the result in words and holds Save. Until phase 25 every answer comes from
// the made-up samples (`stand-in.ts`) and nothing is saved.

export interface LogReadingProps {
  state: StateKey;
  scene: SceneKey;
  /** Where Save and Cancel go back to (checked: the app's own paths only). */
  from: string | undefined;
  onState: (state: StateKey) => void;
  onScene: (scene: SceneKey) => void;
}

export function LogReading(props: LogReadingProps) {
  // The scene's palette colours the whole page, as it will once Settings picks the scene.
  useSceneOnRoot(props.scene);
  // Choosing another state starts the page over with that state's form.
  return <LogPage key={props.state} {...props} />;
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

function LogPage({ state, scene, from, onState, onScene }: LogReadingProps) {
  const router = useRouter();
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp();
  const motion = useEffectiveMotion();
  const start = useMemo(() => stateStart(state), [state]);
  const [form, setForm] = useState<LogForm>(start.form);
  const [more, setMore] = useState(start.more);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const pagesRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const ctx = sampleContext(start.offline, tried);
  const preview = previewSession(sampleItems, form, ctx);
  const item = findItem(sampleItems, form.itemId);

  function change(patch: Partial<LogForm>) {
    setForm((f) => ({ ...f, ...patch }));
    setTried(false);
  }

  function leave(message: string | null) {
    if (message !== null) snackbar.success(message);
    router.history.push(safeNext(from));
  }

  function save() {
    if (!preview.saveAllowed) {
      setTried(true);
      return;
    }
    const answer = savedAnswer(preview, null, start.offline);
    if (answer.ask) setAsking(true);
    else leave(answer.message);
  }

  function show() {
    const target = preview.problemLine !== null ? pagesRef.current : panelRef.current;
    target?.scrollIntoView({ block: "center", behavior: motion === "full" ? "smooth" : "auto" });
  }

  return (
    <div className={installed && phone ? "lg-page lg-installed" : "lg-page"}>
      <Band scene={scene} />
      <div className="lg-wrap">
        {start.offline && (
          <div
            role="status"
            className="relative mt-4 flex items-center gap-2.5 rounded-xl bg-raised px-4 py-3 shadow-[0_0_0_1px_var(--line)]"
          >
            <Icon name="wifi-off" size={20} className="shrink-0" />
            <span>
              You're offline. Sessions you save wait on this device and are sent when you're back.
            </span>
          </div>
        )}
        <header
          className="lg-head"
          data-offline={start.offline ? "" : undefined}
          data-installed={installed && phone ? "" : undefined}
        >
          <h1 className="font-serif text-title font-medium">Log reading</h1>
          <p className="mt-2 text-date font-medium text-text-2">{formatLongDate(sampleToday)}</p>
        </header>

        <SampleStrip state={state} scene={scene} onState={onState} onScene={onScene} />

        <div className="lg-grid">
          <section
            aria-label="Session details"
            className="flex min-w-0 flex-col gap-[2.125rem] max-[700px]:gap-[1.875rem]"
          >
            <ItemRow
              lines={preview.item}
              phone={phone}
              currentId={form.itemId}
              list={(search) => itemList(sampleItems, search)}
              onPick={(id) => {
                setForm((f) => formForItem(findItem(sampleItems, id), f));
                setTried(false);
              }}
            />

            {preview.isOther && (
              <div className="grid grid-cols-[minmax(0,1fr)_10rem] gap-4 max-[700px]:grid-cols-[minmax(0,1fr)_6.875rem]">
                <LogField
                  label="What you read"
                  placeholder="Its title"
                  value={form.otherTitle}
                  onChange={(otherTitle) => {
                    change({ otherTitle });
                  }}
                  error={preview.errors.title}
                  errorId="lg-title-error"
                />
                <LogField
                  label="Pages in it"
                  inputMode="numeric"
                  value={form.otherPages}
                  onChange={(otherPages) => {
                    change({ otherPages });
                  }}
                  error={preview.errors.pages}
                  errorId="lg-pages-error"
                />
              </div>
            )}

            <DateChips
              form={form}
              preview={preview}
              today={sampleToday}
              firstDay={sampleFirstDay}
              onChange={change}
            />

            <div ref={pagesRef}>
              <PagesFields
                form={form}
                preview={preview}
                phone={phone}
                steps={phone ? preview.steps : null}
                onChange={change}
              />
              {preview.thread !== null ? (
                <Thread
                  thread={preview.thread}
                  phone={phone}
                  onPage={(page) => {
                    change({ to: String(page) });
                  }}
                />
              ) : (
                preview.openEnded !== null && (
                  <OpenEnded text={preview.openEnded.text} stretch={preview.openEnded.stretch} />
                )
              )}
            </div>

            <QuickButtons
              buttons={preview.quick}
              endReason={preview.endReason}
              onPick={(page) => {
                change({ to: String(page) });
              }}
            />

            <MoreOptions
              open={more}
              onToggle={() => {
                setMore((m) => !m);
              }}
              form={form}
              onReread={(on) => {
                setForm((f) => formForReread(item, f, on));
                setTried(false);
              }}
              onChange={change}
            />
          </section>

          <ThisSession
            preview={preview}
            phone={phone}
            panelRef={panelRef}
            onSave={save}
            onCancel={() => {
              leave(null);
            }}
            onChangePages={(next) => {
              change({ from: String(next) });
            }}
          />
        </div>
      </div>

      {phone && (
        <SaveBar
          preview={preview}
          onSave={save}
          onCancel={() => {
            leave(null);
          }}
          onShow={show}
        />
      )}

      <SetCompleted
        isOpen={asking}
        phone={phone}
        pagesLine={preview.completion.pagesLine}
        text={preview.completion.text}
        onNotNow={() => {
          setAsking(false);
          leave(savedAnswer(preview, false, start.offline).message);
        }}
        onSet={() => {
          setAsking(false);
          leave(savedAnswer(preview, true, start.offline).message);
        }}
      />
    </div>
  );
}

/** What is made up here, and the two switches (state and scene) that let Bobi try every case. */
function SampleStrip({
  state,
  scene,
  onState,
  onScene,
}: {
  state: StateKey;
  scene: SceneKey;
  onState: (state: StateKey) => void;
  onScene: (scene: SceneKey) => void;
}) {
  return (
    <section
      aria-label="Sample data"
      className="relative mb-8 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-dashed border-line bg-ground px-4 py-3"
    >
      <p className="mr-auto self-center text-label text-text-2">
        Sample data: nothing is saved. Made-up books and a made-up day.
      </p>
      <div className="w-56">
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
      <div className="w-56">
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
