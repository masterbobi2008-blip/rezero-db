import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { QueueView, Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { InfoIcon } from "../../components/InfoIcon";
import { ScoreChip } from "../../components/ScoreChip";
import { Loading, Skeleton } from "../../components/Skeleton";
import { snackbar } from "../../components/Snackbar";
import { formatAsOf, formatWhole } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { SectionTabs } from "../../shell/SectionTabs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { Sheet } from "../log/Sheet";
import { Flip } from "../side-content/Flip";
import "../side-content/side-content.css";
import { useScrolledPast } from "../side-content/useScrolledPast";
import { Change } from "../story/parts";
import { VolumeCover } from "../volumes/parts";
import "../volumes/volumes.css";
import {
  addItem,
  announceSaved,
  removeItem,
  saveLabel,
  savePace,
  savePages,
  undoSaves,
  type What,
} from "./actions";
import { Adder, whatOf } from "./Adder";
import { Current, LogButton } from "./Current";
import { Entry, type ListProps } from "./Entry";
import { History } from "./History";
import { useFocusNext, useMarks, usePlaces } from "./hooks";
import { flat, groupsOf, moved, stepTo, toGo, type Group, type Item } from "./model";
import { MoveMode } from "./MoveMode";
import { makeMove, takeBack, useMoves } from "./moves";
import { Pace } from "./Pace";
import { backOnline, Dashed, SmallField } from "./parts";
import "./queue.css";
import { Road } from "./Road";
import { flyId, useDrag } from "./useDrag";
import { hasOpened, markOpened } from "./visit";

// The Reading Queue (phase 43, Bobi's picks in docs/design/reading-queue-picks.md): the forecast
// with its road, the item being read, what is planned by the volume it follows, and what is read.
// Every word and date is the server's; the page knows only what stands after what.

/** How long the full opening lasts; after it (or at the first press) nothing is held back. */
const openingTime = 1700;
/** How long the outline of a moved item stands. */
const landedTime = 6600;

export interface QueuePageProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  /** The queue as the server sent it; its marks and note are read from here. */
  answer: QueueView | undefined;
  /** The same with the moves on their way made. */
  view: QueueView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  /** The opened item, from the address. */
  open: string | undefined;
  onOpen: (id: string | undefined) => void;
  onRetry: () => void;
  onLog: (item: Item) => void;
}

const rise = (i: number): CSSProperties => ({ "--rq-i": i }) as CSSProperties;

export function QueuePage(props: QueuePageProps) {
  const { scene, status, answer, offline, asOf, errorId, open, onOpen } = props;
  const client = useQueryClient();
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const [road, setRoad] = useState<HTMLDivElement | null>(null);
  const past = useScrolledPast(road);
  const [said, setSaid] = useState("");
  const [tried, setTried] = useState<Schemas["QueuePaceTried"]>();
  const [pacing, setPacing] = useState(false);
  const [books, setBooks] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [label, setLabel] = useState(false);
  /** Where something is being added: the item it goes after ("" for an empty queue). */
  const [adding, setAdding] = useState<string>();
  const [landed, setLanded] = useState<string>();
  const [busy, setBusy] = useState<string>();
  /** The phone's move mode: the item and the moves made in it. */
  const [mode, setMode] = useState<{ id: string; opIds: string[]; from: string }>();
  const [opening, setOpening] = useState<"full" | "quick" | "done">(() =>
    hasOpened() ? "quick" : "full",
  );
  const list = useRef<HTMLDivElement>(null);
  const focusNext = useFocusNext();
  const moves = useMoves();
  const marks = useMarks(answer, motion);

  const ready = status === "ready" && props.view !== undefined;
  const view = pacing && tried?.queue !== undefined ? tried.queue : props.view;

  useEffect(() => {
    if (!ready || opening === "done") return;
    markOpened();
    const end = () => {
      setOpening("done");
    };
    const timer = window.setTimeout(end, openingTime);
    const ends = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const e of ends) window.addEventListener(e, end, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of ends) window.removeEventListener(e, end);
    };
  }, [ready, opening]);

  // Another device changed something: the list has it already, with marks (no Undo here).
  const note = answer?.note;
  useEffect(() => {
    if (note !== undefined) snackbar.success(note);
  }, [answer, note]);

  useEffect(() => {
    if (landed === undefined) return;
    const timer = window.setTimeout(() => {
      setLanded(undefined);
    }, landedTime);
    return () => {
      window.clearTimeout(timer);
    };
  }, [landed]);

  const say = (words: string) => {
    setSaid(words);
  };

  /** Makes a move and says it when the server has; the phone's mode keeps quiet until Done. */
  const move = (item: Item, after: string, quiet = false): string => {
    setLanded(item.id);
    const opId = makeMove(client, { item: item.id, after }, item.name, (saved) => {
      if (quiet) say(saved.said);
      else announceSaved(client, saved, { first: opId }, say);
    });
    if (offline && !quiet && view !== undefined) {
      const behind = flat(view).find((it) => it.id === after)?.name ?? "";
      snackbar.success(`Moved after ${behind}. It is sent when you’re back online.`, {
        label: "Undo",
        onPress: () => {
          takeBack([opId]);
        },
      });
    }
    return opId;
  };

  const drag = useDrag({
    root: list,
    first: view?.current?.item.id,
    onStart: () => {
      onOpen(undefined);
      setAdding(undefined);
      setEditing(undefined);
      setBooks(false);
    },
    onDrop: (item, after) => {
      if (view === undefined) return;
      const all = flat(view);
      if (all[all.findIndex((it) => it.id === item.id) - 1]?.id !== after) move(item, after);
    },
  });
  const places = usePlaces(drag.lifted?.item.id, view?.version ?? "", offline);

  const step = (item: Item, by: "up" | "down") => {
    if (view === undefined) return;
    const all = flat(view);
    const after = stepTo(all, item.id, by);
    if (after === undefined) return;
    move(item, after);
    // The focus stays on the button pressed; at the end of the list, on the one still there.
    const then = stepTo(moved(all, { item: item.id, after }), item.id, by);
    const other = by === "up" ? "down" : "up";
    focusNext(`[data-step="${then === undefined ? other : by}-${item.id}"]`);
  };

  const remove = async (item: Item) => {
    if (view === undefined) return;
    const all = flat(view);
    const at = all.findIndex((it) => it.id === item.id);
    const next = all[at + 1] ?? all[at - 1];
    setBusy(item.id);
    const outcome = await removeItem(client, item.id, say);
    setBusy(undefined);
    if (outcome.kind !== "saved") return;
    if (open === item.id) onOpen(undefined);
    focusNext(`[data-name="${next?.id ?? ""}"]`, "#rq-next", "#rq-title");
  };

  const add = async (after: string, what: What) => {
    const outcome = await addItem(client, after === "" ? null : after, what, say, true);
    if (outcome.kind === "refused" && what.typed === undefined) outcome.tell(outcome.words);
    if (outcome.kind === "saved") {
      setAdding(undefined);
      const id = outcome.data.item ?? "";
      setLanded(id);
      focusNext(`[data-name="${id}"]`, "#rq-title");
    }
    return outcome;
  };

  const pages = async (item: Item, typed: string) => {
    const outcome = await savePages(client, item.id, item.pagesValue, typed, say);
    if (outcome.kind === "saved") {
      setEditing(undefined);
      focusNext(`[data-do="pages-${item.id}"]`, `[data-name="${item.id}"]`);
    }
    return outcome;
  };

  const closePace = () => {
    setPacing(false);
    setTried(undefined);
    focusNext('[data-do="pace"]');
  };

  const adder = (after: string, words: string) => (
    <Adder
      add={words}
      onAdd={(what) => add(after, what)}
      onCancel={
        phone
          ? undefined
          : () => {
              setAdding(undefined);
              focusNext(`[data-add="${after}"] button`);
            }
      }
    />
  );

  /** The line that ends a group, and the panel it turns into (picks 12B). */
  const addLine = (after: string, words: string, variant: "quiet" | "secondary" = "quiet") =>
    adding === after && !phone ? (
      <div
        className="rq-adder"
        role="group"
        aria-label={words}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.stopPropagation();
          setAdding(undefined);
          focusNext(`[data-add="${after}"] button`);
        }}
      >
        {adder(after, words)}
      </div>
    ) : (
      <div className="rq-add" data-add={after}>
        <Change
          offline={offline}
          reason={`You can add to your queue ${backOnline}`}
          variant={variant}
          icon="plus"
          onPress={() => {
            onOpen(undefined);
            setAdding(after);
          }}
        >
          {words}
        </Change>
      </div>
    );

  const banner = offline && ready && (
    <OfflineBanner force className="rq-banner">
      You’re offline. This is the copy saved on this device. You can still move things, and the rest
      works again when you’re back.
    </OfflineBanner>
  );

  const current = view?.current;
  const lifted = drag.lifted;
  const planned =
    lifted === undefined || view === undefined
      ? (view?.items ?? [])
      : view.items.filter((it) => it.id !== lifted.item.id);
  const groups = current === undefined ? [] : groupsOf(current.item, planned);
  const waiting = new Set(offline ? moves.map((m) => m.item) : []);
  const moving =
    mode === undefined || view === undefined
      ? undefined
      : flat(view).find((it) => it.id === mode.id);

  const listProps: ListProps | undefined = view && {
    view,
    marks,
    offline,
    phone,
    open,
    books,
    editing,
    lifted: mode?.id,
    landed,
    waiting,
    busy,
    onOpen: (id) => {
      setBooks(false);
      setAdding(undefined);
      onOpen(id);
    },
    onBooks: setBooks,
    onEdit: (id) => {
      setEditing(id);
      if (id === undefined && editing !== undefined) focusNext(`[data-do="pages-${editing}"]`);
    },
    onPages: pages,
    onStep: step,
    onMove: (item, after) => {
      setBooks(false);
      move(item, after);
      focusNext(`[data-step="to-${item.id}"]`);
    },
    onMoveMode: (item) => {
      const all = flat(view);
      const from = all[all.findIndex((it) => it.id === item.id) - 1]?.id ?? "";
      setMode({ id: item.id, opIds: [], from });
      onOpen(undefined);
      setAdding(undefined);
    },
    onRemove: (item) => void remove(item),
    onLift: (e, item) => {
      const all = flat(view);
      drag.lift(e, item, all[all.findIndex((it) => it.id === item.id) - 1]?.id ?? "");
    },
  };

  const frame = (after: string) =>
    lifted?.after === after && (
      <div key="frame" data-flip="frame" className="rq-frame">
        Lands here
        {places.get(after) !== undefined && ` · done by ${places.get(after) ?? ""}`}
      </div>
    );

  const drawGroup = (group: Group, i: number) => {
    if (view === undefined || listProps === undefined || current === undefined) return null;
    const { volume } = group;
    const start = view.start;
    const own = volume?.id ?? current.item.id;
    const words = volume === undefined ? (start?.add ?? "Add here") : `Add after ${volume.name}`;
    const cover = volume === undefined ? start?.cover : volume.cover;
    const number = volume === undefined ? start?.volume : volume.volume;
    const heading = volume === undefined ? "rq-group-start" : `rq-group-${volume.id}`;
    return (
      <section
        key={group.key}
        aria-labelledby={heading}
        className="rq-group"
        data-rise=""
        style={rise(i)}
      >
        <span className="rq-group-cover" data-flip={`cover-${group.key}`}>
          {number !== undefined &&
            (volume !== undefined && cover?.shown !== true ? (
              <span aria-hidden="true" className="rq-cover rq-cover-number">
                {formatWhole(number)}
              </span>
            ) : (
              <VolumeCover volume={number} state="finished" cover={cover ?? { shown: false }} />
            ))}
        </span>
        <div className="rq-group-list">
          {volume === undefined ? (
            <div className="rq-head rq-head-start" data-flip="start">
              {label && start?.label !== undefined ? (
                <>
                  <h2 id={heading} className="sr-only">
                    {start.title}
                  </h2>
                  <SmallField
                    label="The label"
                    value={start.label.value}
                    offline={offline}
                    reason={`You can change the label ${backOnline}`}
                    className="rq-label-field"
                    onSave={async (typed) => {
                      const { item, value } = start.label ?? { item: "", value: "" };
                      const outcome = await saveLabel(client, item, value, typed, say);
                      if (outcome.kind === "saved") {
                        setLabel(false);
                        focusNext('[data-do="label"]');
                      }
                      return outcome;
                    }}
                    onCancel={() => {
                      setLabel(false);
                      focusNext('[data-do="label"]');
                    }}
                  />
                </>
              ) : (
                <>
                  <h2 id={heading}>{start?.title}</h2>
                  {start?.label !== undefined && (
                    <span className={offline ? "st-off" : undefined}>
                      <Button
                        variant="quiet"
                        iconOnly
                        data-do="label"
                        aria-label="Change the label"
                        aria-disabled={offline ? "true" : undefined}
                        onPress={
                          offline
                            ? undefined
                            : () => {
                                setLabel(true);
                              }
                        }
                      >
                        <Icon name="pencil" />
                      </Button>
                    </span>
                  )}
                </>
              )}
              <span className="rq-note">{toGo(group.items)}</span>
            </div>
          ) : (
            <Entry item={volume} {...listProps} />
          )}
          {frame(own)}
          {group.items.length > 0 && (
            <ul className="rq-items">
              {group.items.flatMap((item) => [
                <li key={item.id}>
                  <Entry item={item} {...listProps} />
                </li>,
                lifted?.after === item.id && <li key="frame">{frame(item.id)}</li>,
              ])}
            </ul>
          )}
          <div data-flip={`add-${group.key}`}>{addLine(group.last, words)}</div>
        </div>
      </section>
    );
  };

  const suggestions = (view?.suggestions ?? []).length > 0 && view !== undefined && (
    <ul className="rq-suggestions" aria-label="What you could read next">
      {view.suggestions.map((it) => (
        <li key={it.story ?? it.library ?? it.name}>
          <span className="rq-found">
            <span className="rq-strong">{it.name}</span>
            <span className="rq-note">{it.line}</span>
          </span>
          {it.score !== undefined && <ScoreChip score={it.score} size="compact" />}
          <span className={offline ? "st-off" : undefined}>
            <Button
              variant="quiet"
              aria-label={`Add ${it.name}`}
              aria-disabled={offline ? "true" : undefined}
              onPress={offline ? undefined : () => void add(current?.item.id ?? "", whatOf(it))}
            >
              Add
            </Button>
          </span>
        </li>
      ))}
    </ul>
  );

  // Something behind the current item is planned, or is being dragged away from there.
  const something = (view?.items ?? []).length > 0;
  const signature = [
    ...groups.flatMap((g) => [g.key, ...g.items.map((it) => it.id)]),
    `open ${open ?? ""} ${String(books)} ${editing ?? ""}`,
    `adding ${adding ?? ""}`,
    `frame ${lifted?.after ?? ""}`,
  ].join("|");
  const addingTo = groups.find((g) => g.last === adding);
  const addWords =
    adding === undefined || view === undefined
      ? ""
      : adding === ""
        ? "Add to queue"
        : addingTo?.volume === undefined
          ? (view.start?.add ?? "Add here")
          : `Add after ${addingTo.volume.name}`;

  const pace = pacing && ready && props.view !== undefined && (
    <Pace
      now={props.view.pace}
      onTried={setTried}
      onClose={closePace}
      onSave={async (typed) => {
        const outcome = await savePace(client, typed, say);
        if (outcome.kind === "saved") closePace();
        return outcome;
      }}
    />
  );

  return (
    <div
      className={cx(
        "lg-page sl-page rq-page",
        installed && "sl-installed",
        moving !== undefined && "rq-moving",
        opening !== "done" && motion !== "off" && `rq-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap rq-wrap">
        <SectionTabs section="reading" />
        {!phone && banner}
        <header className="soft-shade soft-shade-tabs rq-title-block">
          <div className="rq-title-row">
            <h1 id="rq-title" tabIndex={-1}>
              {ready && view !== undefined ? view.title : "Reading Queue"}
            </h1>
            {/* While a pace is tried the title's date is the tried one. */}
            {ready && view?.info !== undefined && !pacing && (
              <InfoIcon info={view.info} from="queue" />
            )}
          </div>
          {status === "loading" && <Skeleton className="sl-sub-skeleton" />}
          {ready && view !== undefined && (
            <>
              {current === undefined ? (
                <p className="rq-sub">Pick one, or search for something else.</p>
              ) : (
                <p className="rq-sub">
                  {view.day !== undefined && `${view.day} · `}
                  <Dashed
                    data-do="pace"
                    off={offline}
                    reason={`You can change the pace ${backOnline}`}
                    aria-expanded={pacing}
                    onPress={() => {
                      if (pacing) closePace();
                      else setPacing(true);
                    }}
                  >
                    {(pacing ? tried?.words : undefined) ?? view.pace.words}
                  </Dashed>
                </p>
              )}
              {view.uncounted !== undefined && <p className="rq-uncounted">{view.uncounted}</p>}
              {asOf !== undefined && (
                <p className="sl-asof rq-asof">
                  <Icon name="history" size={16} />
                  {formatAsOf(asOf)}
                </p>
              )}
            </>
          )}
        </header>
        {phone && banner}

        {status === "loading" && (
          <Loading>
            <div className="rq-loading">
              <Skeleton className="rq-road-skeleton" />
              <Skeleton className="rq-card-skeleton" />
              <Skeleton className="rq-group-skeleton" />
            </div>
          </Loading>
        )}

        {status === "failed" && (
          <div className="sl-state">
            <ErrorState
              title="Couldn't load your queue"
              action={{ label: "Try again", onPress: props.onRetry, icon: "refresh" }}
            >
              Check your connection and try again.
              {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
            </ErrorState>
          </div>
        )}

        {ready && view !== undefined && (
          <>
            <div ref={setRoad} className="rq-road-place">
              {view.road !== undefined && <Road road={view.road} phone={phone} />}
              {pace}
            </div>
            {current !== undefined && (
              <Current
                view={view}
                current={current}
                marks={marks}
                offline={offline}
                phone={phone}
                waiting={waiting.has(current.item.id)}
                editing={editing === current.item.id}
                landed={landed === current.item.id}
                onEdit={(on) => {
                  setEditing(on ? current.item.id : undefined);
                }}
                onPages={pages}
                onLog={() => {
                  props.onLog(current.item);
                }}
                onMove={(item, after) => {
                  move(item, after);
                  focusNext(`[data-name="${item.id}"]`);
                }}
                onRemove={(item) => void remove(item)}
              />
            )}
            {something ? (
              <div
                ref={list}
                className={cx("rq-list", lifted !== undefined && "rq-dragging")}
                {...drag.handlers}
              >
                <Flip signature={signature} motion={motion} className="rq-flip">
                  {groups.map(drawGroup)}
                </Flip>
              </div>
            ) : (
              <section aria-labelledby="rq-next" className="rq-next" data-rise="" style={rise(0)}>
                <h2 id="rq-next" tabIndex={-1} className={cx(current === undefined && "sr-only")}>
                  What’s next?
                </h2>
                {suggestions}
                {addLine(
                  current?.item.id ?? "",
                  current === undefined ? "Add to queue" : "Add something else",
                  current === undefined ? "secondary" : "quiet",
                )}
              </section>
            )}
            {view.history !== undefined && (
              <div data-rise="" style={rise(groups.length)}>
                <History history={view.history} phone={phone} />
              </div>
            )}
          </>
        )}
      </div>

      {ready && past && view !== undefined && (
        <div className="sl-slim rq-slim">
          <div className="sl-slim-in">
            <span className="rq-slim-title">{view.title}</span>
            {!phone && current !== undefined && (
              <span className="sl-slim-end">
                <LogButton
                  offline={offline}
                  onLog={() => {
                    props.onLog(current.item);
                  }}
                />
              </span>
            )}
          </div>
        </div>
      )}

      {lifted !== undefined && (
        <Fly item={lifted.item} left={lifted.left} width={lifted.width} height={lifted.height}>
          {places.get(lifted.after) ?? (offline ? "–" : "")}
        </Fly>
      )}

      {phone && (
        <Sheet
          isOpen={adding !== undefined}
          onOpenChange={(o) => {
            if (!o) setAdding(undefined);
          }}
          title={addWords}
          short
          className="sl-sheet"
          closeLabel="Close the sheet"
        >
          <div className="sl-sheet-body">{adder(adding ?? "", addWords)}</div>
        </Sheet>
      )}

      {phone && moving !== undefined && mode !== undefined && view !== undefined && (
        <MoveMode
          view={view}
          item={moving}
          offline={offline}
          canPutBack={mode.opIds.length > 0}
          onMove={(after) => {
            const opId = move(moving, after, true);
            setMode({ ...mode, opIds: [...mode.opIds, opId] });
            window.setTimeout(() => {
              document.querySelector(`[data-place="${moving.id}"]`)?.scrollIntoView({
                block: "center",
                behavior: motion === "full" ? "smooth" : "auto",
              });
            }, 60);
          }}
          onPutBack={() => {
            const { opIds, id, from } = mode;
            setMode({ ...mode, opIds: [] });
            const [first] = opIds;
            if (first === undefined || takeBack(opIds)) return;
            if (offline) makeMove(client, { item: id, after: from }, moving.name, () => undefined);
            else void undoSaves(client, { first, last: opIds.at(-1) }, say);
          }}
          onDone={() => {
            const { opIds, id } = mode;
            setMode(undefined);
            focusNext(`[data-name="${id}"]`);
            const [first] = opIds;
            if (first === undefined) return;
            const all = flat(view);
            const behind = all[all.findIndex((it) => it.id === id) - 1]?.name ?? "";
            snackbar.success(
              `Moved after ${behind}`,
              {
                label: "Undo",
                onPress: () => {
                  if (!takeBack(opIds)) void undoSaves(client, { first, last: opIds.at(-1) }, say);
                },
              },
              60_000,
            );
          }}
        />
      )}

      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
}

/** The lifted row, under the pointer; it shows the date it would have. */
function Fly({
  item,
  left,
  width,
  height,
  children,
}: {
  item: Item;
  left: number;
  width: number;
  height: number;
  children: ReactNode;
}) {
  return (
    <div
      id={flyId}
      aria-hidden="true"
      className="rq-fly"
      style={{
        left: `${String(left)}px`,
        width: `${String(width)}px`,
        height: `${String(height)}px`,
      }}
    >
      <div className="rq-row">
        <span className="rq-grip" />
        <span className="rq-row-name">
          <span className="rq-name">{item.name}</span>
        </span>
        <span className="rq-chip">
          {item.score !== undefined && <ScoreChip score={item.score} size="compact" />}
        </span>
        <span className="rq-row-pages">{item.pages}</span>
        <span className="rq-date">{children}</span>
      </div>
    </div>
  );
}
