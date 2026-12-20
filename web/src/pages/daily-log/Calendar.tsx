import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Popover } from "react-aria-components/Popover";
import { FilterChip } from "../../components/FilterChip";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { Sheet } from "../log/Sheet";
import type { Calendar, CalendarDay, CalendarMonth, DayDetail } from "./model";

// The calendar heatmap (Bobi's picks 8 to 11): one small month per month, each day a round
// light that is brighter with more pages. On the laptop the months stand side by side
// (oldest at the left; after six months, half-year rows with the newest row on top); on
// the phone they stack two per row, newest first. A tapped day opens its sessions: a
// popover on the laptop, a bottom sheet on the phone. The whole calendar is one Tab stop:
// the arrow keys move a day or a week, Page Up and Page Down a month, Enter opens the day.
// Everything it says comes ready-made (`model.ts`); the page only places it.

const weekdays = ["M", "T", "W", "T", "F", "S", "S"] as const;
const weekdayNames = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export interface CalendarSectionProps {
  calendar: Calendar;
  days: Readonly<Record<string, DayDetail>>;
  today: string;
  phone: boolean;
  /** Whether a day's sessions are in the diary (a reading day): it gets "Show this day in the diary". */
  onShowInDiary: (date: string) => void;
}

export function CalendarSection({
  calendar,
  days,
  today,
  phone,
  onShowInDiary,
}: CalendarSectionProps) {
  const [table, setTable] = useState(false);
  // The cells come in with a wave when the calendar first shows, not when it comes back from the table.
  const [wave, setWave] = useState(true);
  // The open day, and the month it sits in (the laptop's popover opens under that month).
  const [open, setOpen] = useState<{ date: string; month: Element | null } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const openDay = open === null ? undefined : days[open.date];

  const close = () => {
    setOpen(null);
  };
  const show = (date: string) => {
    setOpen(null);
    onShowInDiary(date);
  };

  return (
    <section aria-labelledby="dl-calendar" className="dl-section">
      <div className="dl-section-head">
        <h2 id="dl-calendar" className="dl-h2">
          Calendar
        </h2>
        <button
          type="button"
          className="dl-quiet"
          aria-pressed={table}
          onClick={() => {
            setTable((t) => !t);
            setWave(false);
            setOpen(null);
          }}
        >
          <Icon name={table ? "grid" : "table"} size={20} />
          {table ? "View as calendar" : "View as table"}
        </button>
      </div>
      {table ? (
        <CalendarTable months={calendar.months} />
      ) : (
        <>
          <CalendarGrid
            calendar={calendar}
            today={today}
            phone={phone}
            wave={wave}
            selected={open?.date ?? null}
            gridRef={gridRef}
            onPick={(date, month) => {
              setOpen((current) => (current?.date === date ? null : { date, month }));
            }}
          />
          <Legend />
        </>
      )}
      {openDay !== undefined &&
        (phone ? (
          <Sheet
            isOpen
            onOpenChange={(o) => {
              if (!o) close();
            }}
            title={openDay.heading}
            short
            closeLabel="Close the day"
          >
            <DayBody day={openDay} onShow={show} />
          </Sheet>
        ) : (
          open?.month != null && (
            <Popover
              isOpen
              onOpenChange={(o) => {
                if (!o) close();
              }}
              triggerRef={{ current: open.month }}
              placement="bottom start"
              offset={10}
              className="lg-popover dl-day-popover"
              // A press on another day switches the day; a press on the same day closes it.
              shouldCloseOnInteractOutside={(el) => !gridRef.current?.contains(el)}
            >
              <Dialog aria-labelledby="dl-day-title" className="outline-none">
                <div className="flex items-start justify-between gap-3">
                  <Heading id="dl-day-title" slot="title" level={2} className="dl-pop-date">
                    {openDay.heading}
                  </Heading>
                  <IconButton icon="close" label="Close" onPress={close} />
                </div>
                <DayBody day={openDay} onShow={show} />
              </Dialog>
            </Popover>
          )
        ))}
    </section>
  );
}

/** A tapped day: its meta line, its sessions (or why there are none) and the way to the diary. */
function DayBody({ day, onShow }: { day: DayDetail; onShow: (date: string) => void }) {
  return (
    <div className="dl-day-body">
      <p className="dl-pop-meta">{day.meta}</p>
      {day.empty !== undefined ? (
        <p className="dl-pop-empty">{day.empty}</p>
      ) : (
        <>
          <ul className="dl-pop-list">
            {day.sessions.map((s) => (
              <li key={s.id} className="dl-pop-session">
                <div className="dl-pop-top">
                  <span className="dl-pop-title">{s.title}</span>
                  <span className="dl-pop-range">
                    {s.range} · <span className="dl-pop-pages">{s.pages}</span>
                  </span>
                </div>
                <p className="dl-pop-line">{s.line}</p>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="dl-link"
            onClick={() => {
              onShow(day.date);
            }}
          >
            Show this day in the diary
          </button>
        </>
      )}
    </div>
  );
}

interface GridProps {
  calendar: Calendar;
  today: string;
  phone: boolean;
  wave: boolean;
  selected: string | null;
  gridRef: React.RefObject<HTMLDivElement | null>;
  onPick: (date: string, month: Element | null) => void;
}

/** The months as lights, with one Tab stop and roving focus. */
function CalendarGrid({ calendar, today, phone, wave, selected, gridRef, onPick }: GridProps) {
  // The days a key can reach: every counted day, oldest first (the days still to come are not buttons).
  const reachable = calendar.months.flatMap((m) =>
    m.days.filter((d) => !d.toCome).map((d) => d.date),
  );
  const [focus, setFocus] = useState(reachable.includes(today) ? today : (reachable.at(-1) ?? ""));
  const cells = useRef(new Map<string, HTMLButtonElement>());

  // The wave's order: today first, back to the first day.
  const waveIndex = new Map<string, number>();
  [...reachable].reverse().forEach((d, i) => waveIndex.set(d, i));

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const at = reachable.indexOf(focus);
    if (at === -1) return;
    let next: string | undefined;
    if (e.key === "ArrowRight") next = reachable[at + 1];
    else if (e.key === "ArrowLeft") next = reachable[at - 1];
    else if (e.key === "ArrowDown") next = reachable[at + 7];
    else if (e.key === "ArrowUp") next = reachable[at - 7];
    else if (e.key === "PageDown" || e.key === "PageUp")
      next = monthStep(calendar.months, focus, e.key === "PageDown" ? 1 : -1);
    else return;
    e.preventDefault();
    if (next === undefined) return;
    setFocus(next);
    cells.current.get(next)?.focus();
  }

  const byKey = new Map(calendar.months.map((m) => [m.key, m]));
  const rows: (readonly CalendarMonth[])[] = phone
    ? [[...calendar.months].reverse()]
    : calendar.rows.map((row) => row.map((k) => byKey.get(k)).filter((m) => m !== undefined));

  return (
    <div
      ref={gridRef}
      role="group"
      aria-label="Pages read each day"
      className="dl-months-wrap"
      onKeyDown={onKeyDown}
    >
      {rows.map((row, r) => (
        <div key={r} className={phone ? "dl-months dl-months-phone" : "dl-months"}>
          {row.map((month) => (
            <div
              key={month.key}
              role="group"
              aria-labelledby={`dl-month-${month.key}`}
              className="dl-month"
            >
              <p id={`dl-month-${month.key}`} className="dl-month-name">
                {month.name}
              </p>
              <div className="dl-weekdays" aria-hidden="true">
                {weekdays.map((w, i) => (
                  <abbr key={i} title={weekdayNames[i]}>
                    {w}
                  </abbr>
                ))}
              </div>
              <div className="dl-cells">
                {Array.from({ length: month.blanks }, (_, i) => (
                  <span key={`b${String(i)}`} aria-hidden="true" />
                ))}
                {month.days.map((day) => (
                  <Cell
                    key={day.date}
                    day={day}
                    selected={selected === day.date}
                    tabStop={focus === day.date}
                    wave={wave ? waveIndex.get(day.date) : undefined}
                    cellRef={(el) => {
                      if (el === null) cells.current.delete(day.date);
                      else cells.current.set(day.date, el);
                    }}
                    onFocus={() => {
                      setFocus(day.date);
                    }}
                    onPick={(el) => {
                      onPick(day.date, el.closest(".dl-month"));
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The same place in the next or previous month (the last day when that month is shorter). */
function monthStep(months: readonly CalendarMonth[], date: string, by: 1 | -1): string | undefined {
  const m = months.findIndex((month) => month.days.some((d) => d.date === date));
  const month = months[m];
  const target = months[m + by];
  if (month === undefined || target === undefined) return undefined;
  const place = month.days.findIndex((d) => d.date === date);
  const open = target.days.filter((d) => !d.toCome);
  return (open[Math.min(place, open.length - 1)] ?? open.at(-1))?.date;
}

interface CellProps {
  day: CalendarDay;
  selected: boolean;
  tabStop: boolean;
  wave: number | undefined;
  cellRef: (el: HTMLButtonElement | null) => void;
  onFocus: () => void;
  onPick: (cell: HTMLButtonElement) => void;
}

function Cell({ day, selected, tabStop, wave, cellRef, onFocus, onPick }: CellProps) {
  const style = wave === undefined ? undefined : ({ "--wave": wave } as CSSProperties);
  if (day.toCome)
    return (
      <span role="img" aria-label={day.label} className="dl-cell" data-to-come="">
        <span className="dl-dot" style={style} data-wave={wave === undefined ? undefined : ""} />
      </span>
    );
  return (
    <button
      ref={cellRef}
      type="button"
      className="dl-cell"
      aria-label={day.label}
      aria-haspopup="dialog"
      aria-expanded={selected}
      tabIndex={tabStop ? 0 : -1}
      data-today={day.today ? "" : undefined}
      data-selected={selected ? "" : undefined}
      onFocus={onFocus}
      onClick={(e) => {
        onPick(e.currentTarget);
      }}
    >
      <span
        className="dl-dot"
        data-shade={day.shade}
        data-wave={wave === undefined ? undefined : ""}
        style={style}
      />
    </button>
  );
}

function Legend() {
  return (
    <div className="dl-legend" aria-hidden="true">
      <span>Less</span>
      {([0, 1, 2, 3, 4] as const).map((shade) => (
        <span key={shade} className="dl-legend-cell">
          <span className="dl-dot" data-shade={shade} />
        </span>
      ))}
      <span>More</span>
      <span className="dl-legend-cell dl-legend-today">
        <span className="dl-dot" data-shade={0} data-today-key="" />
      </span>
      <span>Today</span>
    </div>
  );
}

/** The table view (STAT-1): one month at a time, chosen with the month chips. */
function CalendarTable({ months }: { months: readonly CalendarMonth[] }) {
  const [chosen, setChosen] = useState(months.at(-1)?.key ?? "");
  const month = months.find((m) => m.key === chosen) ?? months.at(-1);
  return (
    <div className="dl-table-wrap">
      <div role="group" aria-label="Month" className="dl-chips">
        {[...months].reverse().map((m) => (
          <FilterChip
            key={m.key}
            accent
            isSelected={m.key === month?.key}
            onChange={() => {
              setChosen(m.key);
            }}
          >
            {m.chip}
          </FilterChip>
        ))}
      </div>
      {month !== undefined && (
        <table className="dl-table">
          <caption>{month.caption}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Pages</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {month.rows.map((row) => (
              <tr key={row.date}>
                <th scope="row">{row.dateText}</th>
                <td>{row.pages}</td>
                <td>{row.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
