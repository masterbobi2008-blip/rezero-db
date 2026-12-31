import { Link, useBlocker } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Popover } from "react-aria-components/Popover";
import type { ChapterTarget } from "../../api/calls";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { snackbar } from "../../components/Snackbar";
import { formatAsOf, formatWhole } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { useDocumentTitle } from "../../shell/title";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { Sheet } from "../log/Sheet";
import { Flip } from "../side-content/Flip";
import "../side-content/side-content.css";
import { useScrolledPast } from "../side-content/useScrolledPast";
import { Change } from "../story/parts";
import { Bar } from "./Bar";
import { Books } from "./Books";
import "./chapters.css";
import { DiffersDialog, LeaveDialog } from "./Dialogs";
import {
  fieldId,
  lineButtonId,
  moreId,
  nameOf,
  rowOf,
  saveId,
  type Book,
  type Checked,
  type Difference,
  type Editor,
  type Row as RowData,
  type SaveState,
} from "./model";
import { NameForm } from "./NameForm";
import { OneLine } from "./OneLine";
import { Row, RowMenu } from "./Rows";
import type { OpenedFor } from "./visit";

// Filling in the pages the chapters start on (phase 47, Bobi's picks in
// docs/design/chapter-editor-picks.md): a page of its own, one field per part, the whole row in
// one line when he wants it, and each problem at its row. Everything counted or compared here was
// counted by the server; the page decides only when a problem's sentence shows.

const back = "when you’re back online";
/** How long a snackbar with Undo stays. */
const undoTime = 10_000;

export interface ChaptersPageProps {
  scene: SceneKey;
  target: ChapterTarget;
  status: "ready" | "loading" | "failed" | "no-copy";
  editor: Editor | undefined;
  rows: readonly RowData[];
  onRows: (rows: readonly RowData[]) => void;
  track: boolean;
  onTrack: (on: boolean) => void;
  checked: Checked | undefined;
  /** The server's word is still about an older state of the page. */
  stale: boolean;
  dirty: boolean;
  openedFor: OpenedFor | undefined;
  offline: boolean;
  asOf: string | undefined;
  errorId: string | undefined;
  save: SaveState;
  refused: number;
  onSave: () => void;
  onFill: (line: string) => Promise<string | undefined>;
  differs: readonly Difference[] | undefined;
  onKeepMine: () => void;
  onTakeTheirs: () => void;
  onCloseDiffers: () => void;
  allowLeave: RefObject<boolean>;
  onLeave: () => void;
  /** He chose to keep editing after a question about leaving. */
  onStay: () => void;
  onRetry: () => void;
}

/** Moves the cursor to a control, and brings it into view if it is out of it. */
function focusOn(id: string | undefined): void {
  if (id === undefined) return;
  document.getElementById(id)?.focus();
}

export function ChaptersPage(props: ChaptersPageProps) {
  const { scene, target, status, editor, rows, onRows, track, checked, offline, asOf } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const wide = useMediaQuery("(min-width: 1001px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const [top, setTop] = useState<HTMLDivElement | null>(null);
  const past = useScrolledPast(top);
  const ready = status === "ready" && editor !== undefined && checked !== undefined;

  const volume = "volume" in target;
  const name = volume ? `Volume ${formatWhole(target.volume)}` : "Story";

  // --- What shows -------------------------------------------------------------------------------

  // A problem's sentence comes when its field has been left; every page that was there from the
  // start, or came all at once, counts as left.
  const [left, setLeft] = useState<ReadonlySet<string>>();
  const allLeft = (of: readonly RowData[]) => {
    setLeft(new Set(of.map((r) => r.key)));
  };
  const seen = left ?? new Set(rows.filter((r) => r.start !== "").map((r) => r.key));
  const wordOf = (key: string) => {
    const at = checked?.keys.indexOf(key) ?? -1;
    return at < 0 ? undefined : checked?.check.rows[at];
  };
  const problemOf = (key: string) => (seen.has(key) ? wordOf(key)?.problem : undefined);
  const firstProblem = rows.find((r) => problemOf(r.key) !== undefined);
  const toFix = firstProblem === undefined ? undefined : checked?.check.toFix;
  useDocumentTitle(
    `${toFix === undefined ? "" : "Error: "}${volume ? `Chapters of ${name}` : "Chapters of a story"}`,
  );

  // The rows rise and the bars grow once, as the page opens; a change ends that.
  const [touched, setTouched] = useState(false);
  const change = (next: readonly RowData[]) => {
    setTouched(true);
    onRows(next);
  };

  // --- The cursor -------------------------------------------------------------------------------

  /** Where the focus goes once the page has drawn it. */
  const wanted = useRef<string>(undefined);
  useEffect(() => {
    const id = wanted.current;
    if (id === undefined || document.getElementById(id) === null) return;
    wanted.current = undefined;
    focusOn(id);
  });

  // The first empty field has the cursor on the laptop; on the phone the keyboard waits, unless
  // the page was opened for one part.
  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    const { part } = props.openedFor ?? {};
    const row = part === undefined ? undefined : rows[part];
    const first = row ?? (phone ? undefined : rows.find((r) => r.start === ""));
    if (first !== undefined) focusOn(fieldId(first.key));
  }, [ready, phone, rows, props.openedFor]);

  // A refused save shows every problem and goes to the first one, once the server has named them.
  const { refused, stale } = props;
  const answered = useRef(refused);
  useEffect(() => {
    if (refused === answered.current || stale) return;
    answered.current = refused;
    allLeft(rows);
    const at = checked?.check.rows.findIndex((r) => r.problem !== undefined) ?? -1;
    const key = checked?.keys[at];
    if (key !== undefined) wanted.current = fieldId(key);
  }, [refused, stale, rows, checked]);

  // What a screen reader hears when a field is left: how many are filled in and what is to fix.
  const [leaves, setLeaves] = useState(0);
  const [said, setSaid] = useState("");
  const saidFor = useRef(0);
  useEffect(() => {
    if (leaves === saidFor.current || stale || checked === undefined) return;
    saidFor.current = leaves;
    setSaid([checked.check.count, checked.check.toFix].filter((w) => w !== undefined).join(". "));
  }, [leaves, stale, checked]);

  // --- Snackbars with Undo: they only change this page, so they go with it ----------------------

  const latest = useRef(rows);
  useEffect(() => {
    latest.current = rows;
  }, [rows]);
  const offered = useRef<string>(undefined);
  const withUndo = (words: string, undo: () => void) => {
    offered.current = snackbar.success(
      words,
      {
        label: "Undo",
        onPress: () => {
          undo();
          snackbar.success("Put back");
        },
      },
      undoTime,
    );
  };
  useEffect(
    () => () => {
      if (offered.current !== undefined) snackbar.close(offered.current);
    },
    [],
  );

  // --- Changing the parts -----------------------------------------------------------------------

  const [menu, setMenu] = useState<string>();
  const trigger = useRef<HTMLElement | null>(null);
  const [editing, setEditing] = useState<{ key: string; added: boolean }>();
  const [line, setLine] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const booksButton = useRef<HTMLSpanElement>(null);

  const saving = props.save === "saving";
  const off = !volume && !track;
  const locked = off || offline;

  const start = (key: string, text: string) => {
    // A sentence that shows follows what is typed, and goes as soon as the page is right; a new
    // one waits until the field is left.
    if (problemOf(key) === undefined) {
      const next = new Set(seen);
      next.delete(key);
      setLeft(next);
    }
    change(rows.map((r) => (r.key === key ? { ...r, start: text } : r)));
  };
  const leaveField = (key: string) => {
    if (!seen.has(key)) setLeft(new Set(seen).add(key));
    setLeaves((n) => n + 1);
  };
  const next = (at: number) => {
    const row = rows[at + 1];
    focusOn(row === undefined ? saveId : fieldId(row.key));
  };

  const move = (key: string, by: -1 | 1) => {
    const at = rows.findIndex((r) => r.key === key);
    const out = [...rows];
    const [row] = out.splice(at, 1);
    if (row === undefined) return;
    out.splice(at + by, 0, row);
    setMenu(undefined);
    allLeft(rows);
    change(out);
    wanted.current = moreId(key);
  };
  const remove = (key: string) => {
    const at = rows.findIndex((r) => r.key === key);
    const row = rows[at];
    if (row === undefined) return;
    setMenu(undefined);
    allLeft(rows);
    const out = rows.filter((r) => r.key !== key);
    change(out);
    const after = out[at] ?? out[at - 1];
    wanted.current = after === undefined ? "ch-add" : moreId(after.key);
    withUndo(`${wordOf(key)?.name ?? nameOf(row)} removed`, () => {
      const now = [...latest.current];
      now.splice(at, 0, row);
      change(now);
      wanted.current = moreId(key);
    });
  };
  const add = () => {
    if (checked === undefined) return;
    const { at, part } = checked.check.next;
    const row = rowOf(part);
    setLine(false);
    change([...rows.slice(0, at), row, ...rows.slice(at)]);
    setEditing({ key: row.key, added: true });
  };
  const done = (row: RowData) => {
    change(rows.map((r) => (r.key === row.key ? { ...row, start: r.start } : r)));
    closeName(row.key);
  };
  const closeName = (key: string) => {
    wanted.current = editing?.added === true ? fieldId(key) : moreId(key);
    setEditing(undefined);
  };

  const [picked, setPicked] = useState<string>();
  const used = picked ?? editor?.story?.books.find((b) => b.used)?.id;
  const pick = (book: Book) => {
    setChoosing(false);
    const before = { rows, used };
    const out = book.parts.map(rowOf);
    setLine(false);
    setEditing(undefined);
    change(out);
    setPicked(book.id);
    withUndo(book.said, () => {
      change(before.rows);
      setPicked(before.used);
    });
  };

  // --- Leaving ----------------------------------------------------------------------------------

  const { dirty, allowLeave } = props;
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next: to }) =>
      dirty && !allowLeave.current && current.pathname !== to.pathname,
    enableBeforeUnload: () => dirty && !allowLeave.current,
    withResolver: true,
  });

  const save = () => {
    if (firstProblem !== undefined) {
      focusOn(fieldId(firstProblem.key));
      return;
    }
    // A problem he hasn't been told about yet, because its field was never left.
    if (!stale && checked?.check.canSave === false) {
      allLeft(rows);
      const hidden = rows.find((r) => wordOf(r.key)?.problem !== undefined);
      if (hidden !== undefined) focusOn(fieldId(hidden.key));
      return;
    }
    props.onSave();
  };

  // --- Drawing ----------------------------------------------------------------------------------

  const rise = (i: number) => ({ "data-rise": "", style: { "--ch-i": i } as CSSProperties });
  const menuRow = rows.find((r) => r.key === menu);
  const menuName = menuRow === undefined ? "" : (wordOf(menuRow.key)?.name ?? nameOf(menuRow));
  const menuBody = menuRow !== undefined && (
    <RowMenu
      first={rows[0] === menuRow}
      last={rows.at(-1) === menuRow}
      onEdit={() => {
        setMenu(undefined);
        setEditing({ key: menuRow.key, added: false });
      }}
      onMove={(by) => {
        move(menuRow.key, by);
      }}
      onRemove={() => {
        remove(menuRow.key);
      }}
    />
  );
  const editRow = rows.find((r) => r.key === editing?.key);
  const books = editor?.story?.books ?? [];
  const bookList = <Books books={books} used={used} onPick={pick} />;

  const goBack = (words: boolean) => (
    <Button
      variant={words ? "secondary" : "quiet"}
      iconOnly={!words}
      aria-label={words ? undefined : name}
      onPress={props.onLeave}
    >
      <Icon name="arrow-left" />
      {words && name}
    </Button>
  );

  const bookLink = editor !== undefined && <BookLink target={target}>{editor.bookLink}</BookLink>;

  return (
    <div
      className={cx(
        "lg-page sl-page ch-page",
        installed && "sl-installed",
        !touched && motion !== "off" && "ch-arriving",
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap ch-wrap">
        {offline && (ready || status === "loading") && (
          <OfflineBanner force className="ch-banner">
            You’re offline. This is the copy saved on this device. You can make changes when you’re
            back.
          </OfflineBanner>
        )}

        {status === "loading" && (
          <>
            <h1 className="sr-only">Chapters of {volume ? name : "a story"}</h1>
            <Loading>
              <Skeleton className="ch-sk-back" />
              <Skeleton className="ch-sk-title" />
              <Skeleton className="ch-sk-count" />
              <div className="ch-sk-rows">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i}>
                    <Skeleton className="ch-sk-name" />
                    <Skeleton className="ch-sk-field" />
                    <Skeleton className="ch-sk-bar" />
                  </div>
                ))}
              </div>
            </Loading>
          </>
        )}

        {(status === "failed" || status === "no-copy") && (
          <>
            <div className="ch-way">{goBack(true)}</div>
            <h1 className="sr-only">Chapters of {volume ? name : "a story"}</h1>
            <div className="ch-failed">
              {status === "failed" ? (
                <ErrorState
                  title="Couldn’t load these chapters"
                  action={{ label: "Try again", onPress: props.onRetry, icon: "refresh" }}
                >
                  Check your connection and try again.
                  {props.errorId !== undefined && (
                    <span className="sl-errorid">Error ID: {props.errorId}</span>
                  )}
                </ErrorState>
              ) : (
                <ErrorState
                  title="These chapters aren’t saved on this device"
                  action={{ label: "Try again", onPress: props.onRetry, icon: "refresh" }}
                >
                  Connect to the internet to open them.
                </ErrorState>
              )}
            </div>
          </>
        )}

        {ready && (
          <>
            <div className="ch-way" {...rise(0)}>
              {goBack(true)}
            </div>
            <div ref={setTop} className="soft-shade ch-head" {...rise(1)}>
              <h1>{editor.title}</h1>
              <p className="ch-count">{checked.check.count}</p>
              {asOf !== undefined && offline && (
                <p className="ch-asof">
                  <Icon name="history" size={16} />
                  {formatAsOf(asOf)}
                </p>
              )}
            </div>

            <div className="ch-columns">
              <section aria-labelledby="ch-start">
                {editor.story !== undefined && (
                  <div {...rise(2)}>
                    <Track
                      on={track}
                      offline={offline || saving}
                      onChange={(on) => {
                        setTouched(true);
                        setLine(false);
                        setEditing(undefined);
                        props.onTrack(on);
                      }}
                    />
                    {books.length > 0 && (
                      <span ref={booksButton} className="ch-usebook">
                        <Change
                          offline={offline}
                          reason={`You can choose a book ${back}`}
                          icon="side-content"
                          onPress={() => {
                            if (!saving) setChoosing(true);
                          }}
                        >
                          Use parts from a book
                        </Change>
                      </span>
                    )}
                  </div>
                )}

                <div
                  role="group"
                  aria-labelledby="ch-start"
                  aria-disabled={off ? "true" : undefined}
                >
                  <div className={cx("ch-listhead", off && "ch-faint")} {...rise(3)}>
                    <h2 id="ch-start">Start pages</h2>
                    {rows.length > 0 && !line && (
                      <Change
                        id={lineButtonId}
                        offline={locked}
                        reason={offline ? `You can type ${back}` : undefined}
                        variant="quiet"
                        icon="field"
                        onPress={() => {
                          setEditing(undefined);
                          setLine(true);
                        }}
                      >
                        All in one line
                      </Change>
                    )}
                  </div>

                  {line && !locked && (
                    <OneLine
                      text={rows
                        .map((r) => r.start)
                        .filter((s) => s !== "")
                        .join(" ")}
                      onFill={async (text) => {
                        const wrong = await props.onFill(text);
                        if (wrong !== undefined) return wrong;
                        setTouched(true);
                        allLeft(rows);
                        setLine(false);
                        setLeaves((n) => n + 1);
                        wanted.current = lineButtonId;
                        return undefined;
                      }}
                      onClose={() => {
                        setLine(false);
                        wanted.current = lineButtonId;
                      }}
                    />
                  )}

                  {rows.length === 0 ? (
                    <div className="ch-none" {...rise(4)}>
                      <p className="ch-strong">No parts yet</p>
                      <p className="ch-text2">Add the parts and the pages they start on.</p>
                      <Change
                        id="ch-add"
                        offline={locked}
                        reason={offline ? `You can add a part ${back}` : undefined}
                        icon="plus"
                        onPress={add}
                      >
                        Add a part
                      </Change>
                    </div>
                  ) : (
                    <>
                      <Flip
                        signature={rows.map((r) => r.key).join("|")}
                        // The first list doesn't come from anywhere.
                        motion={motion}
                        className={cx("ch-flip", off && "ch-faint")}
                      >
                        <ol className="ch-rows">
                          {rows.map((row, i) => (
                            <Row
                              key={row.key}
                              row={row}
                              checked={wordOf(row.key)}
                              problem={problemOf(row.key)}
                              i={i + 4}
                              arriving={!touched}
                              motion={motion}
                              off={locked}
                              reason={offline ? `You can type ${back}` : undefined}
                              saving={saving}
                              editing={!phone && !locked && editing?.key === row.key}
                              menuOpen={menu === row.key}
                              onStart={(text) => {
                                start(row.key, text);
                              }}
                              onLeft={() => {
                                leaveField(row.key);
                              }}
                              onNext={() => {
                                next(i);
                              }}
                              onMenu={(button) => {
                                trigger.current = button;
                                setMenu((m) => (m === row.key ? undefined : row.key));
                              }}
                              onDone={done}
                              onCancel={() => {
                                closeName(row.key);
                              }}
                            />
                          ))}
                        </ol>
                      </Flip>
                      <div className="ch-add">
                        <Change
                          id="ch-add"
                          offline={locked}
                          reason={offline ? `You can add a part ${back}` : undefined}
                          variant="quiet"
                          icon="plus"
                          onPress={add}
                        >
                          Add a part
                        </Change>
                      </div>
                    </>
                  )}
                </div>
              </section>

              {wide ? (
                <section aria-labelledby="ch-book" className="ch-side" {...rise(4)}>
                  <h2 id="ch-book">The book</h2>
                  <dl>
                    <dt>First text page</dt>
                    <dd>{editor.firstTextPage}</dd>
                    <dt>Last page</dt>
                    <dd>{editor.lastPage}</dd>
                  </dl>
                  {bookLink}
                </section>
              ) : (
                <p className="ch-bookline">
                  <span>
                    First text page {editor.firstTextPage} · last page{" "}
                    {editor.lastPage.toLowerCase()}
                  </span>
                  {bookLink}
                </p>
              )}
            </div>
          </>
        )}
      </div>

      {ready && past && (
        <div className="sl-slim ch-slim">
          <div className="sl-slim-in">
            {goBack(false)}
            <span className="ch-slim-title">{editor.title}</span>
            <span className="ch-slim-count">{checked.check.short}</span>
          </div>
        </div>
      )}
      {ready && (
        <Bar
          toFix={toFix}
          offline={offline}
          save={props.save}
          phone={phone}
          onSave={save}
          onCancel={props.onLeave}
        />
      )}
      <span className="sr-only" role="status">
        {said}
      </span>

      {phone ? (
        <>
          <Sheet
            isOpen={menuRow !== undefined}
            onOpenChange={(open) => {
              if (!open) setMenu(undefined);
            }}
            title={menuName}
            short
            className="sl-sheet"
            closeLabel="Close the sheet"
          >
            {menuBody}
          </Sheet>
          <Sheet
            isOpen={editRow !== undefined && !locked}
            onOpenChange={(open) => {
              if (!open && editRow !== undefined) closeName(editRow.key);
            }}
            title={
              editRow === undefined ? "" : `Edit ${wordOf(editRow.key)?.name ?? nameOf(editRow)}`
            }
            short
            className="sl-sheet"
            closeLabel="Close the sheet"
          >
            {editRow !== undefined && (
              <NameForm
                row={editRow}
                strip={false}
                onDone={done}
                onCancel={() => {
                  closeName(editRow.key);
                }}
              />
            )}
          </Sheet>
          <Sheet
            isOpen={choosing}
            onOpenChange={setChoosing}
            title="Use parts from a book"
            short
            className="sl-sheet ch-booksheet"
            closeLabel="Close the sheet"
          >
            {bookList}
          </Sheet>
        </>
      ) : (
        <>
          <Popover
            isOpen={menuRow !== undefined}
            onOpenChange={(open) => {
              if (!open) setMenu(undefined);
            }}
            triggerRef={trigger}
            placement="bottom end"
            offset={4}
            className="lg-popover ch-popover"
          >
            <Dialog
              aria-label={menuRow === undefined ? undefined : `More for ${menuName}`}
              className="outline-none"
            >
              {menuBody}
            </Dialog>
          </Popover>
          <Popover
            isOpen={choosing}
            onOpenChange={setChoosing}
            triggerRef={booksButton}
            placement="bottom start"
            offset={8}
            className="lg-popover ch-bookpop"
          >
            <Dialog aria-label="Use parts from a book" className="outline-none">
              {bookList}
            </Dialog>
          </Popover>
        </>
      )}

      {blocker.status === "blocked" && (
        <LeaveDialog
          words={checked?.check.leaving ?? ""}
          phone={phone}
          onLeave={() => {
            blocker.proceed();
          }}
          onStay={() => {
            props.onStay();
            blocker.reset();
          }}
        />
      )}
      {props.differs !== undefined && (
        <DiffersDialog
          rows={props.differs}
          phone={phone}
          onKeepMine={props.onKeepMine}
          onTakeTheirs={() => {
            setEditing(undefined);
            setLeft(undefined);
            props.onTakeTheirs();
          }}
          onClose={props.onCloseDiffers}
        />
      )}
    </div>
  );
}

/** To where the book's own pages are edited: the volume's edit form, or the story's. */
function BookLink({ target, children }: { target: ChapterTarget; children: string }) {
  return "volume" in target ? (
    <Link
      to="/volumes/$number"
      params={{ number: String(target.volume) }}
      state={{ editVolume: true }}
      className="ch-link"
    >
      {children}
    </Link>
  ) : (
    <Link to="/side-content/$id/edit" params={{ id: target.story }} className="ch-link">
      {children}
    </Link>
  );
}

/** The switch of a story: the whole line is the button (picks 6C). */
function Track({
  on,
  offline,
  onChange,
}: {
  on: boolean;
  offline: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby="ch-track"
      aria-describedby="ch-track-line"
      aria-disabled={offline ? "true" : undefined}
      title={offline ? `You can change it ${back}` : undefined}
      className={cx("ch-track", offline && "ch-off")}
      onClick={
        offline
          ? undefined
          : () => {
              onChange(!on);
            }
      }
    >
      <span>
        <span id="ch-track" className="ch-strong">
          Track chapters
        </span>
        <span id="ch-track-line" className="ch-muted">
          Its chapters show on the story, on Home and in Log reading.
        </span>
      </span>
      <span aria-hidden="true" className="ch-switch" />
    </button>
  );
}
