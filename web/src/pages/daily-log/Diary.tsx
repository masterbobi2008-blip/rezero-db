import { useQueries } from "@tanstack/react-query";
import { useState, type CSSProperties } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Popover } from "react-aria-components/Popover";
import { diaryPageQuery } from "../../api/page-queries";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { Loading, Skeleton } from "../../components/Skeleton";
import { Sheet } from "../log/Sheet";
import {
  entryOf,
  type DailyLogView,
  type DiaryDay,
  type DiaryEntry,
  type DiaryPage,
  type DiarySession,
  type MonthDiary,
} from "./model";

// The diary (Bobi's picks 12 to 15): the reading days newest first on a timeline rail, each
// with a light sized by its pages; a quiet line for the rest days between; two-line session
// rows with a mini ribbon. Tapping a row opens the session (a popover on the laptop, a sheet on
// the phone) with Edit and Delete. The current month is open; earlier months are folded and
// open on tap. Each shows 20 reading days at a time.

/** Where a month's diary has got to: the cursors of the pages added after its first, and a day it was opened down to. */
export interface MonthState {
  befores: readonly string[];
  through?: string;
}

/**
 * A month's diary as far as it is open (phase 28): its first page (the view's own for the
 * current month, else asked for), or the page that runs down to `through`, then one page for
 * each cursor `before`. The server cuts the pages and words every line; this only lines them up.
 */
export function useMonthDiary(
  month: string,
  state: MonthState,
  first: DiaryPage | undefined,
): MonthDiary & { retry: () => void } {
  const results = useQueries({
    queries: [
      ...(first === undefined || state.through !== undefined
        ? [diaryPageQuery(month, state.through === undefined ? {} : { through: state.through })]
        : []),
      ...state.befores.map((before) => diaryPageQuery(month, { before })),
    ],
  });
  const fetchedFirst = first === undefined || state.through !== undefined;
  const pages: (DiaryPage | undefined)[] = [];
  if (fetchedFirst) pages.push(results[0]?.data ?? first);
  else pages.push(first);
  const extras = fetchedFirst ? results.slice(1) : results;
  for (const r of extras) pages.push(r.data);
  const entries = pages.flatMap((p) => (p?.entries ?? []).flatMap((e) => entryOf(e) ?? []));
  const lastIndex = pages.length - 1;
  const lastResult = fetchedFirst ? results[lastIndex] : results[lastIndex - 1];
  const last = pages[lastIndex];
  const failed = last === undefined && lastResult?.isError === true;
  return {
    entries,
    more: last?.more === undefined ? null : { label: last.more.label, before: last.more.before },
    loading: last === undefined && lastResult !== undefined && !failed,
    failed,
    retry: () => {
      void lastResult?.refetch();
    },
  };
}

/** The id of a day's heading, which "Show this day in the diary" and a delete move the focus to. */
export function dayHeadingId(date: string): string {
  return `dl-day-${date}`;
}

export interface DiarySectionProps {
  view: DailyLogView;
  phone: boolean;
  offline: boolean;
  months: Readonly<Record<string, MonthState>>;
  openMonths: ReadonlySet<string>;
  onMore: (month: string, before: string) => void;
  onToggleMonth: (month: string) => void;
  onEdit: (session: DiarySession) => void;
  onDelete: (session: DiarySession, date: string) => void;
}

export function DiarySection({
  view,
  phone,
  offline,
  months,
  openMonths,
  onMore,
  onToggleMonth,
  onEdit,
  onDelete,
}: DiarySectionProps) {
  // The open session, its day, and its row (the laptop's popover hangs from the row).
  const [open, setOpen] = useState<{ session: DiarySession; date: string; row: Element } | null>(
    null,
  );
  const { current, folded } = view.diary;

  const rowProps = {
    phone,
    openId: open?.session.id ?? null,
    onOpen: (session: DiarySession, date: string, row: Element) => {
      setOpen((o) => (o?.session.id === session.id ? null : { session, date, row }));
    },
  };

  const close = () => {
    setOpen(null);
  };
  const body =
    open === null ? null : (
      <SessionBody
        session={open.session}
        offline={offline}
        onEdit={() => {
          close();
          onEdit(open.session);
        }}
        onDelete={() => {
          close();
          onDelete(open.session, open.date);
        }}
      />
    );

  return (
    <>
      <MonthBlock
        month={current.key}
        first={current.page}
        state={months[current.key] ?? none}
        offline={offline}
        onMore={onMore}
        rowProps={rowProps}
      />
      {folded.length > 0 && (
        <ul className="dl-folded" aria-label="Earlier months">
          {folded.map((month) => {
            const isOpen = openMonths.has(month.key);
            return (
              <li key={month.key}>
                <button
                  type="button"
                  className="dl-month-row"
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? `dl-fold-${month.key}` : undefined}
                  onClick={() => {
                    onToggleMonth(month.key);
                  }}
                >
                  <span className="dl-month-title">{month.name}</span>
                  <span className="dl-month-line">{month.line}</span>
                  <Icon name={isOpen ? "chevron-up" : "chevron-down"} className="dl-chevron" />
                </button>
                {isOpen && (
                  <div id={`dl-fold-${month.key}`} className="dl-fold-body">
                    <MonthBlock
                      month={month.key}
                      first={undefined}
                      state={months[month.key] ?? none}
                      offline={offline}
                      onMore={onMore}
                      rowProps={rowProps}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {open !== null &&
        (phone ? (
          <Sheet
            isOpen
            onOpenChange={(o) => {
              if (!o) close();
            }}
            title={open.session.title}
            short
            closeLabel="Close the session"
          >
            {body}
          </Sheet>
        ) : (
          <Popover
            isOpen
            onOpenChange={(o) => {
              if (!o) close();
            }}
            triggerRef={{ current: open.row }}
            placement="bottom end"
            offset={8}
            className="lg-popover dl-session-popover"
          >
            <Dialog aria-labelledby="dl-session-title" className="outline-none">
              <div className="flex items-start justify-between gap-3">
                <Heading id="dl-session-title" slot="title" level={2} className="dl-pop-date">
                  {open.session.title}
                </Heading>
                <IconButton icon="close" label="Close" onPress={close} />
              </div>
              {body}
            </Dialog>
          </Popover>
        ))}
    </>
  );
}

const none: MonthState = { befores: [] };

/** One month's open diary: its days, and "Show the other N days" (or the line saying it couldn't load). */
function MonthBlock({
  month,
  first,
  state,
  offline,
  onMore,
  rowProps,
}: {
  month: string;
  first: DiaryPage | undefined;
  state: MonthState;
  offline: boolean;
  onMore: (month: string, before: string) => void;
  rowProps: RowProps;
}) {
  const diary = useMonthDiary(month, state, first);
  const empty = diary.entries.length === 0;
  return (
    <>
      <DiaryList entries={diary.entries} {...rowProps} />
      {empty && diary.loading && (
        <Loading>
          <Skeleton className="dl-skel-row" />
        </Loading>
      )}
      {diary.failed && (
        <p className="dl-offline-line">
          <Icon name="wifi-off" size={16} className="shrink-0" />
          {offline ? "These days aren’t on this device." : "Couldn’t load these days."}
          {!offline && (
            <button type="button" className="dl-quiet" onClick={diary.retry}>
              Try again
            </button>
          )}
        </p>
      )}
      {diary.more !== null && (
        <MoreButton
          label={diary.more.label}
          busy={diary.loading}
          onPress={() => {
            if (diary.more !== null) onMore(month, diary.more.before);
          }}
        />
      )}
    </>
  );
}

function MoreButton({
  label,
  busy,
  onPress,
}: {
  label: string;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <div className="dl-more">
      <button
        type="button"
        className="dl-secondary"
        aria-disabled={busy}
        onClick={busy ? undefined : onPress}
      >
        {label}
      </button>
    </div>
  );
}

interface RowProps {
  phone: boolean;
  openId: string | null;
  onOpen: (session: DiarySession, date: string, row: Element) => void;
}

function DiaryList({ entries, ...rowProps }: { entries: readonly DiaryEntry[] } & RowProps) {
  if (entries.length === 0) return null;
  return (
    <ol className="dl-diary">
      {entries.map((entry) =>
        entry.kind === "rest" ? (
          <li key={entry.key} className="dl-rest">
            <span className="dl-rail-dot" aria-hidden="true" />
            {entry.text}
          </li>
        ) : (
          <Day key={entry.date} day={entry} {...rowProps} />
        ),
      )}
    </ol>
  );
}

function Day({ day, ...rowProps }: { day: DiaryDay } & RowProps) {
  return (
    <li className="dl-day">
      <span className="dl-rail-light" data-shade={day.shade} aria-hidden="true" />
      <h3 id={dayHeadingId(day.date)} tabIndex={-1} className="dl-day-head">
        <span className="dl-day-date">{day.heading}</span>
        <span className="dl-day-meta">{day.meta}</span>
      </h3>
      <ul className="dl-rows">
        {day.sessions.map((s) => (
          <li key={s.id}>
            <SessionRow session={s} date={day.date} {...rowProps} />
          </li>
        ))}
      </ul>
    </li>
  );
}

function SessionRow({
  session,
  date,
  phone,
  openId,
  onOpen,
}: { session: DiarySession; date: string } & RowProps) {
  const isOpen = openId === session.id;
  const marks =
    session.chapters !== undefined ||
    session.reread ||
    session.estimated ||
    session.note !== undefined;
  const pill = <span className="dl-pill">{session.kind}</span>;
  return (
    <button
      type="button"
      className="dl-row"
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      data-open={isOpen ? "" : undefined}
      onClick={(e) => {
        onOpen(session, date, e.currentTarget);
      }}
    >
      <span className="dl-row-main">
        <span className="dl-row-top">
          <span className="dl-row-title">
            {session.title}
            {!phone && pill}
          </span>
          <span className="dl-row-range">
            {session.range} · <span className="dl-row-pages">{session.pages}</span>
          </span>
        </span>
        {(phone || marks) && (
          <span className="dl-row-marks">
            {phone && pill}
            {session.chapters !== undefined && (
              <span className="dl-row-chapters">{session.chapters}</span>
            )}
            {session.reread && (
              <span className="dl-mark">
                <Icon name="repeat" size={16} />
                Re-read
              </span>
            )}
            {session.estimated && (
              <span className="dl-mark">
                <Icon name="ruler" size={16} />
                Estimated
              </span>
            )}
            {session.note !== undefined && (
              <span className="dl-note-mark">
                <Icon name="note" size={16} />
                {session.note}
              </span>
            )}
          </span>
        )}
        <MiniRibbon session={session} />
      </span>
      <Icon name="chevron-right" size={20} className="dl-row-chevron" />
    </button>
  );
}

/** The item's earlier progress and this session's stretch, scaled by CSS from whole page counts. */
function MiniRibbon({ session }: { session: DiarySession }) {
  const r = session.ribbon;
  if (r === undefined) return <span className="dl-mini dl-mini-open" aria-hidden="true" />;
  return (
    <span
      className="dl-mini"
      aria-hidden="true"
      data-reread={r.reread ? "" : undefined}
      style={{ "--done": r.done, "--to": r.to, "--total": r.total } as CSSProperties}
    >
      <span className="dl-mini-before" />
      <span className="dl-mini-stretch" />
    </span>
  );
}

/** A session, opened: its lines, its note, and Edit and Delete (unavailable offline, with why). */
function SessionBody({
  session,
  offline,
  onEdit,
  onDelete,
}: {
  session: DiarySession;
  offline: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="dl-session-body">
      <p className="dl-pop-meta">{session.meta}</p>
      <p className="dl-session-pages">{session.pagesLine}</p>
      {session.chapters !== undefined && <p className="dl-pop-line">{session.chapters}</p>}
      {session.note !== undefined && (
        <p className="dl-note">
          <Icon name="note" size={16} className="mt-0.5 shrink-0" />
          {session.note}
        </p>
      )}
      <div className="dl-session-actions">
        <button
          type="button"
          className={cx("dl-secondary", "dl-half")}
          aria-disabled={offline}
          onClick={offline ? undefined : onEdit}
        >
          <Icon name="pencil" size={16} />
          Edit session
        </button>
        <button
          type="button"
          className={cx("dl-destructive", "dl-half")}
          aria-disabled={offline}
          onClick={offline ? undefined : onDelete}
        >
          <Icon name="bin" size={16} />
          Delete session
        </button>
      </div>
      {offline && (
        <p className="dl-offline-line">
          <Icon name="wifi-off" size={16} className="shrink-0" />
          You can edit and delete sessions when you’re back online.
        </p>
      )}
    </div>
  );
}
