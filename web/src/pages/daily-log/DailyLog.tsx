import { Link, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { formatAsOf } from "../../format/format";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { useInstalledApp } from "../../shell/installed";
import { useMediaQuery } from "../../shell/useMediaQuery";
import type { SceneKey } from "../concept3/scenes";
import { Band } from "../log/Band";
import "../log/log.css";
import { CalendarSection } from "./Calendar";
import "./daily-log.css";
import { dayHeadingId, DiarySection, monthDiary } from "./Diary";
import { OnThisDevice, Trash } from "./Extras";
import type { DailyLogSource, DeviceRow, DiarySession, Strip, StripTile } from "./model";

// The Daily Log (phase 27, Bobi's picks in docs/design/daily-log-picks.md): under the short
// scene band, the title with its line and Log reading; the strip of four (today, streaks,
// days, pages); the calendar heatmap; and the sessions as a diary. Everything it shows comes
// ready-made from its source (`model.ts`): the made-up sample in phase 27, the server from
// phase 28. The page itself works nothing out.

export interface DailyLogPageProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  source: DailyLogSource | null;
  /** The server can't be reached: the page shows the kept copy, "As of …". */
  offline: boolean;
  /** When the kept copy was made (offline only). */
  asOf?: string;
  errorId?: string;
  deviceRows: readonly DeviceRow[];
  /** Opened at the start (the sample's states 6 and 10). */
  startTrashOpen?: boolean;
  startOpenMonth?: string;
  /** The sample's switches, above the header. */
  sampleStrip?: ReactNode;
  onRetry: () => void;
  onEdit: (session: DiarySession) => void;
  onDelete: (session: DiarySession) => void;
  onRestore: (id: string) => void;
  onFix: (key: string) => void;
  onDiscard: (key: string) => void;
}

/** Moves the focus to an element once it exists, and again after a closing sheet has finished. */
function focusOn(id: string, smooth: boolean) {
  const go = () => {
    const el = document.getElementById(id);
    if (el === null) return false;
    el.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    el.focus({ preventScroll: true });
    return true;
  };
  if (!go()) return;
  // A sheet hands the focus back to what opened it when its slide-out ends: take it again, but
  // only from there (the page, or the cell or row that opened it), never from something the
  // person has opened or chosen since.
  setTimeout(() => {
    const active = document.activeElement;
    const target = document.getElementById(id);
    if (target === null || active === target) return;
    if (active === null || active === document.body || active.matches(".dl-cell, .dl-row"))
      target.focus({ preventScroll: true });
  }, 450);
}

export function DailyLogPage({
  scene,
  status,
  source,
  offline,
  asOf,
  errorId,
  deviceRows,
  startTrashOpen = false,
  startOpenMonth,
  sampleStrip,
  onRetry,
  onEdit,
  onDelete,
  onRestore,
  onFix,
  onDiscard,
}: DailyLogPageProps) {
  const navigate = useNavigate();
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const [trashOpen, setTrashOpen] = useState(startTrashOpen);
  const [openMonths, setOpenMonths] = useState<ReadonlySet<string>>(
    new Set(startOpenMonth === undefined ? [] : [startOpenMonth]),
  );
  const [blocks, setBlocks] = useState<Readonly<Record<string, number>>>({});

  /** After "Show this day in the diary" or a delete, the focus goes to the day's heading
   * (or to "Sessions" when that day is gone), once the page has been drawn again. */
  const focusDay = (date: string) => {
    setTimeout(() => {
      const id = dayHeadingId(date);
      focusOn(document.getElementById(id) !== null ? id : "dl-sessions", motion === "full");
    }, 0);
  };

  const view = source?.view;
  const showLog = status === "ready" && view !== undefined && !view.firstDay;

  function showInDiary(date: string) {
    if (source === null) return;
    const month = date.slice(0, 7);
    const isCurrent = month === source.view.diary.current.key;
    // Open the month (an earlier one is folded) and as many pages of 20 days as it takes.
    let n = blocks[month] ?? 1;
    while (
      n < 20 &&
      !monthDiary(source, month, n).entries.some((e) => e.kind === "day" && e.date === date)
    )
      n += 1;
    setBlocks((b) => ({ ...b, [month]: n }));
    if (!isCurrent) setOpenMonths((o) => new Set([...o, month]));
    focusDay(date);
  }

  return (
    <div className={installed ? "lg-page lg-installed dl-page" : "lg-page dl-page"}>
      <Band scene={scene} />
      <div className="lg-wrap">
        {sampleStrip}
        {!phone && <OfflineBanner force={offline} className="relative mt-4" />}
        <header
          className="dl-head"
          data-installed={installed ? "" : undefined}
          data-offline={offline && !phone ? "" : undefined}
        >
          <div className="dl-head-text">
            <h1 className="font-serif text-title font-medium">Daily Log</h1>
            {status === "loading" ? (
              <Skeleton className="mt-2 h-[1.125rem] w-60" />
            ) : (
              view !== undefined &&
              status === "ready" && <p className="dl-subtitle">{view.subtitle}</p>
            )}
            {offline && asOf !== undefined && status === "ready" && (
              <p className="dl-asof">
                <Icon name="history" size={16} />
                {formatAsOf(asOf)}
              </p>
            )}
          </div>
          {(showLog || status === "loading") && (
            <Link to="/log" search={{ from: "/daily-log" }} className="dl-log-button">
              <span aria-hidden="true" className="dl-log-glow" />
              <Icon name="plus" size={20} />
              Log reading
            </Link>
          )}
        </header>
        {phone && <OfflineBanner force={offline} className="relative mt-[1.125rem]" />}

        {status === "failed" ? (
          <div className="dl-failed">
            <ErrorState
              title="Couldn’t load the Daily Log"
              action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
            >
              Check your connection and try again.
            </ErrorState>
            {errorId !== undefined && <p className="dl-error-id">Error ID: {errorId}</p>}
          </div>
        ) : status === "loading" || view === undefined || source === null ? (
          <LoadingBlocks />
        ) : (
          <div className="dl-body">
            <StripView strip={view.strip} />
            <CalendarSection
              calendar={view.calendar}
              days={view.days}
              today={view.today}
              phone={phone}
              onShowInDiary={showInDiary}
            />
            <section aria-labelledby="dl-sessions" className="dl-section dl-sessions">
              <h2 id="dl-sessions" tabIndex={-1} className="dl-h2 dl-sessions-head">
                Sessions
              </h2>
              {deviceRows.length > 0 && (
                <OnThisDevice rows={deviceRows} onFix={onFix} onDiscard={onDiscard} />
              )}
              {view.firstDay ? (
                <EmptyState
                  level={3}
                  title="No sessions yet"
                  action={{
                    label: "Log reading",
                    onPress: () => void navigate({ to: "/log", search: { from: "/daily-log" } }),
                  }}
                >
                  Your first session lights the first day.
                </EmptyState>
              ) : (
                <DiarySection
                  source={source}
                  phone={phone}
                  offline={offline}
                  blocks={blocks}
                  openMonths={openMonths}
                  onMore={(month) => {
                    setBlocks((b) => ({ ...b, [month]: (b[month] ?? 1) + 1 }));
                  }}
                  onToggleMonth={(month) => {
                    setOpenMonths((o) => {
                      const next = new Set(o);
                      if (next.has(month)) next.delete(month);
                      else next.add(month);
                      return next;
                    });
                  }}
                  onEdit={onEdit}
                  onDelete={(session, date) => {
                    onDelete(session);
                    focusDay(date);
                  }}
                />
              )}
              <Trash
                label={view.trash.label}
                items={view.trash.items}
                open={trashOpen}
                offline={offline}
                onToggle={() => {
                  setTrashOpen((o) => !o);
                }}
                onRestore={onRestore}
              />
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

/** The strip of four: tiles in a row on the laptop, two rows of two in between, a list on the phone. */
function StripView({ strip }: { strip: Strip }) {
  return (
    <ul className="dl-strip" aria-label="Your reading in numbers">
      <Tile tile={strip.today} />
      <Tile tile={strip.streaks}>
        <span role="img" aria-label={strip.streaks.lightsLabel} className="dl-lights">
          {strip.streaks.lights.map((state, i) => (
            <span key={i} className="dl-light" data-state={state} />
          ))}
        </span>
      </Tile>
      <Tile tile={strip.days} />
      <Tile tile={strip.pages} />
    </ul>
  );
}

function Tile({ tile, children }: { tile: StripTile; children?: ReactNode }) {
  return (
    <li className="dl-tile">
      <div className="dl-tile-head">
        <p className="dl-tile-label">{tile.label}</p>
        <p className="dl-tile-value">
          {tile.value}
          {tile.unit !== "" && <span className="dl-tile-unit"> {tile.unit}</span>}
        </p>
        {children}
      </div>
      <div className="dl-tile-lines">
        <p>{tile.lines[0]}</p>
        <p>{tile.lines[1]}</p>
      </div>
    </li>
  );
}

/** Blocks shaped like the page while it loads, and "Loading…" said once. */
function LoadingBlocks() {
  return (
    <Loading>
      <div className="dl-body">
        <div className="dl-skel-strip">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="dl-skel-tile" />
          ))}
        </div>
        <div className="dl-section">
          <Skeleton className="h-6 w-35" />
          <Skeleton className="dl-skel-calendar" />
        </div>
        <div className="dl-section dl-sessions">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="dl-skel-row" />
          ))}
        </div>
      </div>
    </Loading>
  );
}
