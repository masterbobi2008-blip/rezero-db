import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { fromAt, windowAt, windowWeeks, type Change, type Kind } from "./address";
import { useWidth } from "./device";

type Weeks = Schemas["StatsWeeks"];
export type Week = Schemas["StatsWeek"];

/** A young journey doesn't stretch: its weeks take no more room than this many would. */
const fewest = 12;
/** The room a month's name needs under the axis. */
const labelRoom = 34;

/** The grid behind a chart, each line with its value at the left. */
export function Grid({ scale }: { scale: readonly Schemas["StatsLine"][] }) {
  return (
    <div aria-hidden="true" className="sa-grid">
      {scale.map((line) => (
        <span key={line.label} className="sa-line" style={{ bottom: `${line.at}%` }}>
          <span>{line.label}</span>
        </span>
      ))}
    </div>
  );
}

const pct = (value: string) => `${value}%`;

/**
 * The months under the axis, each at its first week. One without room is left out; on a long
 * journey the first one and each new year say the year.
 */
function monthNames(shown: readonly Week[], width: number, room: number, long: boolean) {
  const step = width / room;
  const inset = (step - Math.min(step * 0.72, 46)) / 2;
  const names: { left: number; month: string; year?: string; says: boolean }[] = [];
  for (const [i, w] of shown.entries()) {
    const left = i * step + inset;
    const last = names.at(-1);
    if (w.month === undefined || left > width - 24) continue;
    if (last !== undefined && left - last.left < labelRoom) continue;
    names.push({ left, month: w.month, year: w.year, says: long && w.year !== last?.year });
  }
  return names;
}

/**
 * Pages per week (5A, 6B, 9B): a bar per week, each a button over its whole column. Together they
 * are one stop for the keyboard; the arrows move between them, or open the next one while a week
 * is open. From the 27th week on it shows 26 of them, with the strip of all under it.
 */
export function WeeksChart({
  weeks,
  kind,
  open,
  at,
  onChange,
  onFocusNext,
  tips,
  started,
}: {
  weeks: Weeks;
  kind: Kind;
  /** The open week's place in the list; -1 for none. */
  open: number;
  /** The place of the first week shown. */
  at: number;
  onChange: Change;
  /** What gets the focus once the page has changed. */
  onFocusNext: (selector: string) => void;
  /** Resting the mouse on a bar shows its pages (laptop). */
  tips: boolean;
  started: boolean;
}) {
  const list = weeks.weeks;
  const starts = list.filter((w) => w.window !== undefined);
  const long = starts.length > 0;
  const [plot, width] = useWidth(1150);
  const [stop, setStop] = useState<string>();
  const [rest, setRest] = useState<string>();

  const shown = long ? list.slice(at, at + windowWeeks) : list;
  const room = long ? windowWeeks : Math.max(shown.length, fewest);
  const tabStop =
    shown.find((w) => w.monday === (list[open]?.monday ?? stop))?.monday ?? shown.at(-1)?.monday;
  /** The window's address once this week is in sight. */
  const inSight = (place: number) => fromAt(list, windowAt(list, fromAt(list, at), place));

  const press = (place: number) => {
    const week = list[place];
    if (week === undefined) return;
    onChange({
      week: place === open ? undefined : week.monday,
      from: inSight(place),
    });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const here = list.findIndex((w) => w.monday === tabStop);
    const to = { ArrowLeft: here - 1, ArrowRight: here + 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = list[to];
    if (next === undefined || to === here) return;
    setStop(next.monday);
    onFocusNext(`[data-week="${next.monday}"]`);
    if (open >= 0) press(to);
    else if (inSight(to) !== fromAt(list, at)) onChange({ from: inSight(to) });
  };

  const names = monthNames(shown, width, room, long);
  const resting = tips ? shown.findIndex((w) => w.monday === rest) : -1;
  const tip = shown[resting];

  return (
    <>
      <div
        className={cx(
          "sa-chart sa-weeks",
          long && "sa-weeks-long",
          open >= 0 && "sa-has-open",
          kind === "side" && "sa-of-side",
        )}
        style={{ "--sa-room": room, "--sa-count": shown.length } as CSSProperties}
      >
        <Grid scale={weeks.scale} />
        <div
          ref={plot}
          role={started ? "group" : undefined}
          aria-label={started ? "Weeks" : undefined}
          className="sa-plot"
          onKeyDown={onKeyDown}
          onPointerLeave={() => {
            setRest(undefined);
          }}
        >
          {!started && <span aria-hidden="true" className="sa-first" />}
          {started &&
            // Kept by place, not by week: moving the window must not play the bars again.
            shown.map((w, i) => {
              const bar = w[kind];
              return (
                <button
                  key={i}
                  type="button"
                  data-week={w.monday}
                  aria-label={bar.label}
                  aria-pressed={list[open] === w}
                  tabIndex={w.monday === tabStop ? 0 : -1}
                  className="sa-week"
                  style={{ "--sa-i": i, "--sa-h": bar.height } as CSSProperties}
                  onFocus={() => {
                    setStop(w.monday);
                  }}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") setRest(w.monday);
                  }}
                  onClick={() => {
                    press(list.indexOf(w));
                  }}
                >
                  <span
                    className={cx(
                      "sa-bar",
                      w.part && "sa-bar-part",
                      bar.pages === "0" && "sa-bar-none",
                    )}
                  />
                  {bar.best && <span className="sa-best">{bar.pages}</span>}
                </button>
              );
            })}
          {tip !== undefined && list[open] !== tip && (
            <span
              aria-hidden="true"
              className={cx("sa-tip", tip[kind].best && "sa-tip-best")}
              style={
                {
                  "--sa-i": resting,
                  bottom: pct(tip[kind].height),
                } as CSSProperties
              }
            >
              <b>{tip[kind].tip}</b> {tip.tipDates}
            </span>
          )}
        </div>
        <div aria-hidden="true" className="sa-months">
          {names.map((name) => (
            <span key={name.left} style={{ left: name.left }}>
              {name.month}
              {name.says && <span className="sa-year">{name.year}</span>}
            </span>
          ))}
        </div>
      </div>
      {long && (
        <Strip
          weeks={list}
          starts={starts}
          kind={kind}
          at={at}
          onMove={(place) => {
            onChange({
              from: fromAt(list, place),
              // An opened week that leaves the window closes.
              ...((open < place || open >= place + windowWeeks) && { week: undefined }),
            });
          }}
        />
      )}
    </>
  );
}

/**
 * Every week, small, with a frame over those the chart shows (9B). The frame is a slider: it
 * follows the finger, an arrow moves it four weeks, and a press beside it centres it there.
 */
function Strip({
  weeks,
  starts,
  kind,
  at,
  onMove,
}: {
  weeks: readonly Week[];
  starts: readonly Week[];
  kind: Kind;
  at: number;
  onMove: (place: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; from: number } | undefined>(undefined);

  const last = starts.length - 1;
  const move = (place: number) => {
    const to = Math.max(0, Math.min(last, place));
    if (to !== at) onMove(to);
  };
  /** The nearest place a frame can start at. */
  const nearest = (wanted: number) => {
    const to = starts.findIndex((_, i) => i + 0.5 >= wanted);
    move(to < 0 ? last : to);
  };
  const weeksIn = (px: number) => {
    const width = box.current?.getBoundingClientRect().width ?? 0;
    return width > 0 ? (px / width) * weeks.length : 0;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const left = box.current?.getBoundingClientRect().left ?? 0;
    const pressed = weeksIn(e.clientX - left);
    const inFrame = pressed >= at && pressed <= at + windowWeeks;
    if (inFrame) {
      grip.current = { x: e.clientX, from: at };
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      nearest(pressed - windowWeeks / 2);
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (grip.current === undefined) return;
    nearest(grip.current.from + weeksIn(e.clientX - grip.current.x));
  };
  const drop = () => {
    grip.current = undefined;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const to = {
      ArrowLeft: at - 4,
      ArrowDown: at - 4,
      ArrowRight: at + 4,
      ArrowUp: at + 4,
      Home: 0,
      End: last,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    move(to);
  };

  return (
    <div className={cx("sa-strip", kind === "side" && "sa-of-side")}>
      <p>All {weeks.length} weeks</p>
      <div
        ref={box}
        className="sa-strip-box"
        style={{ "--sa-all": weeks.length, "--sa-at": at } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        <div aria-hidden="true" className="sa-strip-bars">
          {weeks.map((w, i) => (
            <i
              key={w.monday}
              className={cx(i >= at && i < at + windowWeeks && "sa-in")}
              style={{ height: pct(w[kind].height) }}
            />
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Weeks shown"
          aria-valuemin={1}
          aria-valuemax={starts.length}
          aria-valuenow={at + 1}
          aria-valuetext={starts[at]?.window}
          className="sa-frame"
          onKeyDown={onKeyDown}
        />
      </div>
    </div>
  );
}
