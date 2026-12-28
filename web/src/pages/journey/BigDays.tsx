import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";

type BigDay = Schemas["JourneyBigDay"];

/** A short stretch doesn't get giant days: a line has room for at least this many. */
const fewest = 12;

/**
 * The days of a volume or of side stories, enlarged (pick 9B): a column in its shade with its
 * pages above it, and under it the parts finished on it. Each is a button; together they are one
 * stop for the keyboard, and the arrow keys move between them.
 */
export function BigDays({
  title,
  days,
  side,
  perLine,
  marked,
  onDay,
}: {
  title: string;
  days: readonly BigDay[];
  side: boolean;
  perLine: number;
  marked: number | undefined;
  onDay: (day: number) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [stop, setStop] = useState(days[0]?.day ?? 1);
  const lines: BigDay[][] = [];
  days.forEach((day, i) => {
    if (i % perLine === 0) lines.push([]);
    lines.at(-1)?.push(day);
  });
  const columns = lines.length > 1 ? perLine : Math.max(days.length, fewest);

  const onKeyDown = (e: KeyboardEvent) => {
    const at = days.findIndex((d) => d.day === stop);
    const to = {
      ArrowLeft: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at - perLine,
      ArrowDown: at + perLine,
      Home: 0,
      End: days.length - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = days[to];
    if (next === undefined) return;
    setStop(next.day);
    root.current?.querySelector<HTMLElement>(`[data-day="${String(next.day)}"]`)?.focus();
  };

  return (
    <div
      ref={root}
      role="group"
      aria-label={`Days of ${title}`}
      className={cx("jn-big-days", side && "jn-big-side")}
      style={{ "--jn-columns": columns } as CSSProperties}
      onKeyDown={onKeyDown}
    >
      {lines.map((line, l) => (
        <div key={line[0]?.day} className="jn-big-line">
          {line.map((day, i) => (
            <div key={day.day} className="jn-big-cell">
              <button
                type="button"
                data-day={day.day}
                aria-label={day.label}
                aria-expanded={marked === day.day}
                tabIndex={day.day === stop ? 0 : -1}
                className="jn-big-day"
                style={{ "--jn-i": l * perLine + i } as CSSProperties}
                onFocus={() => {
                  setStop(day.day);
                }}
                onClick={() => {
                  onDay(day.day);
                }}
              >
                <span className="jn-big-pages">{day.pages}</span>
                <span
                  className={cx("jn-big-column", day.shade > 0 && `jn-shade-${String(day.shade)}`)}
                />
              </button>
              {/* Short for the eye ("4 E"); the button's name says it in words. */}
              {!side && (
                <span aria-hidden="true" className="jn-big-finished">
                  {day.finished}
                </span>
              )}
            </div>
          ))}
          <p
            aria-hidden="true"
            className="jn-big-dates"
            style={{ gridColumn: `1 / span ${String(line.length)}` }}
          >
            <span>{line[0]?.date}</span>
            {line.length > 3 && <span>{line.at(-1)?.date}</span>}
          </p>
        </div>
      ))}
    </div>
  );
}
