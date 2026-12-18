import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  changeReadingSession,
  changeStoryStatus,
  previewLog,
  saveSession,
  type LogPreviewRequest,
} from "../../api/client";
import { newOpId } from "../../api/opId";
import { safeNext } from "../../auth/next";
import { snackbar } from "../../components/Snackbar";
import { formatLongDate } from "../../format/format";
import { useEffectiveMotion } from "../../shell/prefs";
import { useInstalledApp } from "../../shell/installed";
import { useMediaQuery } from "../../shell/useMediaQuery";
import type { SceneKey } from "../concept3/scenes";
import { Band } from "./Band";
import { DateChips, MoreOptions, PagesFields, QuickButtons, LogField } from "./Fields";
import { ItemRow } from "./ItemPicker";
import { narrowList } from "./list";
import "./log.css";
import type { ListGroup, LogDay, LogForm, SessionPreview, SessionSaved } from "./model";
import { SaveBar } from "./SaveBar";
import { SetCompleted } from "./SetCompleted";
import { ThisSession } from "./ThisSession";
import { OpenEnded, Thread } from "./Thread";

// Log reading (phase 24, Bobi's picks in docs/design/log-reading-picks.md; the real data
// and saves came in phase 25): a page, not a dialog. The form sits straight on the deck; a
// raised "This session" panel on the right shows the result in words and holds Save. The
// page works nothing out: every line, message, target and percentage is the server's
// answer to the form as it stands (`POST /previews/log`), asked again, a moment after the
// last key, whenever the form changes.

/** How long after the last change the page asks the server again. */
const settleMs = 150;

export interface LogPageProps {
  scene: SceneKey;
  /** Where Save and Cancel go back to (checked: the app's own paths only). */
  from: string | undefined;
  day: LogDay;
  /** The form the page opens with, and the server's answer for it. */
  start: LogForm;
  startPreview: SessionPreview;
  /** The item list (a new session only; an edit can't change its item). */
  groups: readonly ListGroup[];
  /** Set when a logged session is being edited. */
  editing?: { id: string; version: number; heading: string };
}

/** The request the form makes: the form's fields and what the answer depends on besides. */
function requestFor(form: LogForm, tried: boolean, editing: string | undefined): LogPreviewRequest {
  return {
    work: form.work,
    from: form.from,
    to: form.to,
    dateMode: form.dateMode,
    otherDate: form.otherDate,
    reread: form.reread,
    estimated: form.estimated,
    otherTitle: form.otherTitle,
    otherPages: form.otherPages,
    tried,
    editing,
  };
}

function sameForm(a: LogForm, b: LogForm): boolean {
  return (
    a.work === b.work &&
    a.from === b.from &&
    a.to === b.to &&
    a.dateMode === b.dateMode &&
    a.otherDate === b.otherDate &&
    a.reread === b.reread &&
    a.estimated === b.estimated &&
    a.otherTitle === b.otherTitle &&
    a.otherPages === b.otherPages
  );
}

/** A value that follows `value` only after it has stayed put for `ms`. */
function useSettled<T>(value: T, ms: number, same: (a: T, b: T) => boolean): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (same(settled, value)) return undefined;
    const timer = setTimeout(() => {
      setSettled(value);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  });
  return settled;
}

export function LogPage({ scene, from, day, start, startPreview, groups, editing }: LogPageProps) {
  const router = useRouter();
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp();
  const motion = useEffectiveMotion();
  const [form, setForm] = useState<LogForm>(start);
  const [more, setMore] = useState(start.notes !== "" || start.reread || start.estimated);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<SessionSaved | null>(null);
  const [asking, setAsking] = useState(false);
  const pagesRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  // One operation ID per set of details: a retry of the same details is the same save (D15 N1);
  // changing anything makes a new one.
  const opId = useRef(newOpId());

  // What is asked: the form as it stood a moment ago. Until the person changes something the
  // opening answer stands, and nothing is asked.
  const asked = useSettled(
    { form, tried },
    settleMs,
    (a, b) => sameForm(a.form, b.form) && a.tried === b.tried,
  );
  const untouched = sameForm(asked.form, start) && !asked.tried;
  const answer = useQuery({
    queryKey: ["views", "log-preview", requestFor(asked.form, asked.tried, editing?.id)],
    queryFn: () => previewLog(requestFor(asked.form, asked.tried, editing?.id)),
    enabled: !untouched,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
  });
  const preview: SessionPreview = untouched ? startPreview : (answer.data ?? startPreview);

  function change(patch: Partial<LogForm>) {
    opId.current = newOpId();
    setForm((f) => ({ ...f, ...patch }));
    setTried(false);
  }

  function leave(message: string | null) {
    if (message !== null) snackbar.success(message);
    router.history.push(safeNext(from));
  }

  async function save() {
    if (saving) return;
    if (!preview.saveAllowed) {
      setTried(true);
      return;
    }
    setSaving(true);
    try {
      if (editing !== undefined) {
        const result = await changeReadingSession(editing.id, {
          baseVersion: editing.version,
          work: form.work,
          from: form.from,
          to: form.to,
          dateMode: form.dateMode,
          otherDate: form.otherDate,
          reread: form.reread,
          estimated: form.estimated,
          otherTitle: form.otherTitle,
          otherPages: form.otherPages,
          notes: form.notes,
        });
        if (result.kind === "saved") leave(result.data.message);
        else if (result.kind === "invalid") fixDetails();
        else snackbar.error("This session was changed somewhere else. Reload the page to see it.");
        return;
      }
      const result = await saveSession({
        opId: opId.current,
        work: form.work,
        from: form.from,
        to: form.to,
        dateMode: form.dateMode,
        otherDate: form.otherDate,
        reread: form.reread,
        estimated: form.estimated,
        otherTitle: form.otherTitle,
        otherPages: form.otherPages,
        notes: form.notes === "" ? null : form.notes,
      });
      if (result.kind === "invalid") fixDetails();
      else if (result.kind === "conflict") {
        snackbar.error(
          "That save was already sent with other details. Reload the page and try again.",
        );
      } else if (result.data.askCompleted) {
        setSaved(result.data);
        setAsking(true);
      } else leave(result.data.message);
    } catch {
      // Nothing is lost: the same details keep the same operation ID, so a retry counts once.
      snackbar.error("Couldn’t save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  function fixDetails() {
    setTried(true);
    snackbar.error("Some details need fixing before this can be saved.");
  }

  async function answerCompleted(completed: boolean) {
    setAsking(false);
    const story = saved?.story;
    if (saved === null) return;
    if (!completed || story === undefined) {
      leave(saved.message);
      return;
    }
    try {
      const result = await changeStoryStatus(story.id, story.version, "completed");
      if (result.kind === "saved") leave(saved.completedMessage ?? saved.message);
      else {
        snackbar.error(
          "The session is saved, but the story changed elsewhere. Set it Completed again from its page.",
        );
        leave(saved.message);
      }
    } catch {
      snackbar.error(
        "The session is saved, but Completed couldn’t be set. Try again from the story’s page.",
      );
      leave(saved.message);
    }
  }

  function show() {
    const target = preview.problemLine !== undefined ? pagesRef.current : panelRef.current;
    target?.scrollIntoView({ block: "center", behavior: motion === "full" ? "smooth" : "auto" });
  }

  const cancel = () => {
    leave(null);
  };

  return (
    <div className={installed && phone ? "lg-page lg-installed" : "lg-page"}>
      <Band scene={scene} />
      <div className="lg-wrap">
        <header className="lg-head" data-installed={installed && phone ? "" : undefined}>
          <h1 className="font-serif text-title font-medium">
            {editing !== undefined ? editing.heading : "Log reading"}
          </h1>
          <p className="mt-2 text-date font-medium text-text-2">{formatLongDate(day.today)}</p>
        </header>

        <div className="lg-grid">
          <section
            aria-label="Session details"
            className="flex min-w-0 flex-col gap-[2.125rem] max-[700px]:gap-[1.875rem]"
          >
            <ItemRow
              lines={preview.item}
              phone={phone}
              currentId={form.work}
              canChange={editing === undefined}
              list={(search) => narrowList(groups, search)}
              onPick={(id) => {
                const entry = groups.flatMap((g) => g.entries).find((e) => e.id === id);
                if (entry === undefined) return;
                change({
                  work: entry.id,
                  from: entry.from,
                  to: "",
                  reread: entry.reread,
                  otherTitle: "",
                  otherPages: "",
                });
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
              today={day.today}
              firstDay={day.firstDay}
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
              {preview.thread !== undefined ? (
                <Thread
                  thread={preview.thread}
                  phone={phone}
                  onPage={(page) => {
                    change({ to: String(page) });
                  }}
                />
              ) : (
                preview.openEnded !== undefined && (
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
                // Re-read starts from the item's first page; turning it off, from its next page.
                change({
                  reread: on,
                  from: String(on ? preview.item.firstPage : preview.item.nextPage),
                  to: "",
                });
              }}
              onChange={change}
            />
            {editing !== undefined && <DeleteLater />}
          </section>

          <ThisSession
            preview={preview}
            phone={phone}
            panelRef={panelRef}
            onSave={() => void save()}
            onCancel={cancel}
            onChangePages={(next) => {
              change({ from: String(next) });
            }}
          />
        </div>
      </div>

      {phone && (
        <SaveBar preview={preview} onSave={() => void save()} onCancel={cancel} onShow={show} />
      )}

      <SetCompleted
        isOpen={asking}
        phone={phone}
        pagesLine={preview.completion.pagesLine}
        text={preview.completion.text}
        onNotNow={() => {
          void answerCompleted(false);
        }}
        onSet={() => {
          void answerCompleted(true);
        }}
      />
    </div>
  );
}

/** "Delete session" is worded now and built with the Daily Log's undo and Trash (phase 28). */
function DeleteLater() {
  return (
    <div className="border-t border-line/70 pt-3">
      <p className="text-label text-muted">
        Deleting a session comes with the Daily Log, where it can be undone from the Trash.
      </p>
    </div>
  );
}
