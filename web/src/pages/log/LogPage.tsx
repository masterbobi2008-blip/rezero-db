import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { changeReadingSession, previewLog, type LogPreviewRequest } from "../../api/calls";
import { changeStoryStatus } from "../../api/client";
import { newOpId } from "../../api/opId";
import { safeNext } from "../../auth/next";
import { Button } from "../../components/Button";
import { Icon } from "../../components/icons";
import { snackbar } from "../../components/Snackbar";
import { formatLongDate } from "../../format/format";
import { AsOf } from "../../outbox/AsOf";
import { useOnline } from "../../outbox/connection";
import { discard, saveSession, useOutbox, waitingIn } from "../../outbox/queue";
import { sofiaToday } from "../../outbox/sofia";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { useInstalledApp } from "../../shell/installed";
import { useMediaQuery } from "../../shell/useMediaQuery";
import type { Saved } from "../../sw/outbox";
import type { SceneKey } from "../../scenes/scenes";
import { deleteSession } from "../daily-log/trash";
import { Band } from "./Band";
import { DateChips, MoreOptions, PagesFields, QuickButtons, LogField } from "./Fields";
import { ItemRow } from "./ItemPicker";
import { narrowList } from "./list";
import "./log.css";
import type { ListGroup, LogDay, LogForm, SessionPreview } from "./model";
import { offlinePreview, unknownPage } from "./offline";
import { placed } from "./place";
import { SaveBar } from "./SaveBar";
import { SetCompleted } from "./SetCompleted";
import { ThisSession } from "./ThisSession";
import { OpenEnded, Thread } from "./Thread";
import { WaitingNote } from "./WaitingNote";

// Log reading (phase 24, Bobi's picks in docs/design/log-reading-picks.md; the real data
// and saves came in phase 25): a page, not a dialog. The form sits straight on the deck; a
// raised "This session" panel on the right shows the result in words and holds Save. The
// page works nothing out: every line, message, target and percentage is the server's
// answer to the form as it stands (`POST /previews/log`), asked again, a moment after the
// last key, whenever the form changes. Only the thread's light doesn't wait for it (`place.ts`).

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
  /** Set when a session the server refused is being fixed: saving it again removes the old one (phase 26). */
  fixing?: string;
  /** The query key of the opening view, so the page can say "As of…" when it is a kept copy. */
  asOfKey?: readonly unknown[];
}

/** What a save made while offline says (the design's words, docs/design/log-reading-picks.md). */
const queuedWords = "Saved on this device. It’s sent when you’re back online.";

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

export function LogPage({
  scene,
  from,
  day,
  start,
  startPreview,
  groups,
  editing,
  fixing,
  asOfKey,
}: LogPageProps) {
  const router = useRouter();
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp();
  const motion = useEffectiveMotion();
  const [form, setForm] = useState<LogForm>(start);
  const [more, setMore] = useState(start.notes !== "" || start.reread || start.estimated);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [asking, setAsking] = useState(false);
  const pagesRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  // One operation ID per set of details: a retry of the same details is the same save (D15 N1);
  // changing anything makes a new one.
  const opId = useRef(newOpId());
  // Whether the server can be reached; without it the page keeps what is typed and Save puts the
  // session in the outbox (phase 26).
  const online = useOnline();
  const outbox = useOutbox();

  // What is asked: the form as it stood a moment ago. Until the person changes something the
  // opening answer stands, and nothing is asked.
  const asked = useSettled(
    { form, tried },
    settleMs,
    (a, b) => sameForm(a.form, b.form) && a.tried === b.tried,
  );
  const untouched = fixing === undefined && sameForm(asked.form, start) && !asked.tried;
  const answer = useQuery({
    queryKey: ["views", "log-preview", requestFor(asked.form, asked.tried, editing?.id)],
    // The answer keeps the item it was for, so offline the page knows what its last answer described.
    queryFn: async () => ({
      work: asked.form.work,
      preview: await previewLog(requestFor(asked.form, asked.tried, editing?.id)),
    }),
    enabled: !untouched && online,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
  });
  const offline = !online && editing === undefined;
  const entryOf = (id: string) => groups.flatMap((g) => g.entries).find((e) => e.id === id);
  const preview: SessionPreview = offline
    ? offlinePreview(
        answer.data ?? { work: start.work, preview: startPreview },
        form,
        entryOf(form.work),
        tried,
      )
    : untouched
      ? startPreview
      : (answer.data?.preview ?? startPreview);
  // Today in Sofia: the server's while it can be asked, the device's own Sofia date without it.
  const today = online ? day.today : sofiaToday(new Date());
  const waitingHere = waitingIn(outbox).filter((e) => e.shown.work === form.work);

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
      // Every save goes through the outbox (phase 26): kept on the device first, then sent at once
      // when the server can be reached, so nothing is lost and a retry counts once (D15 N1).
      const result = await saveSession({ form, title: preview.title, opId: opId.current });
      if (result.kind === "signed-out") return; // the app leads to sign-in; the session stays kept
      if (result.kind === "refused") {
        const { status } = result.problem;
        if (status === 409) {
          snackbar.error(
            "That save was already sent with other details. Reload the page and try again.",
          );
        } else if (status === 404) {
          snackbar.error("That item isn’t there any more. Pick another and save again.");
        } else fixDetails();
        return;
      }
      if (fixing !== undefined) await discard(fixing); // the fixed session replaces the refused one
      if (result.kind === "queued") leave(queuedWords);
      else if (result.answer.askCompleted) {
        setSaved(result.answer);
        setAsking(true);
      } else leave(result.answer.message);
    } catch {
      // Nothing is lost: an editing change can be sent again, and a new session is already kept.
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
        <OfflineBanner className="relative mt-4" />
        <header
          className="lg-head"
          data-installed={installed && phone ? "" : undefined}
          data-offline={!online ? "" : undefined}
        >
          <h1 className="font-serif text-title font-medium">
            {editing !== undefined ? editing.heading : "Log reading"}
          </h1>
          <p className="mt-2 text-date font-medium text-text-2">{formatLongDate(today)}</p>
          {asOfKey !== undefined && <AsOf queryKey={asOfKey} />}
        </header>

        <div className="lg-grid">
          <section
            aria-label="Session details"
            className="flex min-w-0 flex-col gap-[2.125rem] max-[700px]:gap-[1.875rem]"
          >
            {waitingHere.length > 0 && <WaitingNote entries={waitingHere} />}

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
              today={today}
              firstDay={day.firstDay}
              onChange={change}
            />

            <div ref={pagesRef}>
              <PagesFields
                form={form}
                preview={preview}
                phone={phone}
                steps={phone && !offline ? preview.steps : null}
                onChange={change}
              />
              {preview.thread !== undefined ? (
                <Thread
                  thread={placed(
                    preview.thread,
                    form,
                    untouched ? start.work : (answer.data?.work ?? start.work),
                  )}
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

            {preview.quick.length > 0 && (
              <QuickButtons
                buttons={preview.quick}
                endReason={preview.endReason}
                onPick={(page) => {
                  change({ to: String(page) });
                }}
              />
            )}

            <MoreOptions
              open={more}
              onToggle={() => {
                setMore((m) => !m);
              }}
              form={form}
              onReread={(on) => {
                // Re-read starts from the item's first page; turning it off, from its next page.
                // (Offline, for an item the server hasn't described since the page opened, the page is unknown.)
                const page = on ? preview.item.firstPage : preview.item.nextPage;
                change({ reread: on, from: page === unknownPage ? "" : String(page), to: "" });
              }}
              onChange={change}
            />
            {editing !== undefined && (
              <DeleteSession
                id={editing.id}
                version={editing.version}
                offline={!online}
                onDeleted={() => {
                  router.history.push("/daily-log");
                }}
              />
            )}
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

/**
 * "Delete session" on the edit page (phase 28): it works at once, no question asked, and the Daily
 * Log it goes to says "Session deleted" with Undo (the same words and ten seconds as there). It
 * needs the server, so offline it is unavailable, with its line.
 */
function DeleteSession({
  id,
  version,
  offline,
  onDeleted,
}: {
  id: string;
  version: number;
  offline: boolean;
  onDeleted: () => void;
}) {
  const client = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  return (
    <div className="space-y-2 border-t border-line/70 pt-3">
      <Button
        variant="destructive"
        isPending={deleting}
        aria-disabled={offline}
        onPress={() => {
          if (offline || deleting) return;
          setDeleting(true);
          void deleteSession(client, id, version).then((done) => {
            setDeleting(false);
            if (done) onDeleted();
          });
        }}
      >
        <Icon name="bin" size={16} />
        Delete session
      </Button>
      {offline && (
        <p className="flex items-center gap-2 text-label text-muted">
          <Icon name="wifi-off" size={16} className="shrink-0" />
          You can delete sessions when you’re back online.
        </p>
      )}
    </div>
  );
}
