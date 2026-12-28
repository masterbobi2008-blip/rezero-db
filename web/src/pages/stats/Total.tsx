import { Link } from "@tanstack/react-router";
import { useId, useState, type CSSProperties, type KeyboardEvent, type Ref } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { SmallSpine } from "../volumes/SmallSpine";
import type { Change, Kind } from "./address";
import { useWidth } from "./device";
import { Grid } from "./Weeks";

type Month = Schemas["StatsMonth"];
type Book = Schemas["StatsBook"];

/** Every how many months one is written, when they get close. */
const everies = [1, 2, 3, 6, 12] as const;

/** A row of buttons that is one stop for the keyboard. */
function useOneStop(ids: readonly string[], pressed: string | undefined, attribute: string) {
  const [stop, setStop] = useState<string>();
  const at = pressed ?? (stop !== undefined && ids.includes(stop) ? stop : ids.at(-1));
  return {
    tabIndex: (id: string) => (id === at ? 0 : -1),
    setStop,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const here = ids.findIndex(
        (id) => (e.target as HTMLElement).closest(`[data-${attribute}="${id}"]`) !== null,
      );
      const to = { ArrowLeft: here - 1, ArrowRight: here + 1, Home: 0, End: ids.length - 1 }[e.key];
      if (here < 0 || to === undefined) return;
      e.preventDefault();
      const next = ids[to];
      if (next === undefined) return;
      e.currentTarget.querySelector<HTMLElement>(`[data-${attribute}="${next}"]`)?.focus();
    },
  };
}

/** The words under the axis; on a long journey the first month and each new year say the year. */
function monthNames(
  months: readonly Month[],
  { today, long, short }: { today: Month | undefined; long: boolean; short: boolean },
) {
  return months.map((m, i) => {
    const last = m === today;
    return {
      m,
      last,
      name: last ? "today" : short ? m.name : `end of ${m.name}`,
      says: long && !last && m.year !== months[i - 1]?.year ? m.year : undefined,
    };
  });
}

/**
 * The total (7B, 8C): the line with a point at the end of each month and one at today, and under
 * it the finished volumes on a shelf, each on the day it was finished. What is pressed is said
 * in the line under it.
 */
export function TotalChart({
  total,
  kind,
  month,
  book,
  long,
  phone,
  started,
  onChange,
  infoRef,
}: {
  total: Schemas["StatsTotal"];
  kind: Kind;
  month: Month | undefined;
  book: Book | undefined;
  /** More weeks than one window: the months say their year. */
  long: boolean;
  phone: boolean;
  started: boolean;
  onChange: Change;
  infoRef: Ref<HTMLDivElement>;
}) {
  const clip = useId();
  const [plot, width] = useWidth(1124);
  const { months } = total;
  const books = kind === "side" ? [] : total.books;
  const monthStop = useOneStop(
    months.map((m) => m.id),
    month?.id,
    "month",
  );
  const bookStop = useOneStop(
    books.map((b) => String(b.number)),
    book === undefined ? undefined : String(book.number),
    "book",
  );

  const px = (at: string) => (Number(at) / 100) * width;
  const today = months.at(-1);

  // Which months are written: those with room, counted back from today.
  const [first, second] = months;
  const gap =
    months.length > 2 && first !== undefined && second !== undefined
      ? px(second.at) - px(first.at)
      : 99;
  const every = everies.find((n) => n * gap >= (phone ? 44 : 64)) ?? 12;
  const back = (i: number) => months.length - 1 - i;
  const written = (i: number) => back(i) % every === 0;
  const before = months.at(-2);
  const roomForToday =
    !phone &&
    (every > 1 || before === undefined || today === undefined || px(today.at) - px(before.at) > 66);
  const saysTotal = (m: Month, i: number) => {
    if (m === month) return true;
    if (month !== undefined && Math.abs(px(m.at) - px(month.at)) <= 50) return false;
    if (m === today) return true;
    return written(i) && today !== undefined && px(today.at) - px(m.at) > (phone ? 38 : 52);
  };
  const names = monthNames(
    months.filter((m, i) => written(i) && (m !== today || roomForToday)),
    {
      today,
      long,
      short: gap < 90 || phone,
    },
  );

  // The books stand as wide as they can; closer than 21 px all of them get thin.
  const places = books.map((b) => px(b.at));
  const closest = Math.min(99, ...places.slice(1).map((x, i) => x - (places[i] ?? 0)));
  const spine = Math.max(5, Math.min(phone ? 22 : 30, closest - 3));
  const thin = spine < 18;

  const between = (a: string, b: string) => (Number(a) + Number(b)) / 2;

  return (
    <>
      <div
        className={cx(
          "st-chart st-total",
          long && "st-total-long",
          books.length > 0 && "st-has-books",
          thin && "st-thin",
          kind === "side" && "st-of-side",
        )}
        style={
          {
            "--spine-w": `${String(spine)}px`,
            "--st-months": months.length,
            "--st-books": books.length,
          } as CSSProperties
        }
      >
        <Grid scale={total.scale} />
        <div ref={plot} className="st-plot">
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="st-drawing"
          >
            <clipPath id={clip}>
              <rect className="st-curtain" x="-1" y="-4" width="102" height="108" />
            </clipPath>
            <polyline
              clipPath={`url(#${clip})`}
              points={total[kind]}
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {books.length > 0 && (
            <div aria-hidden="true" className="st-threads">
              {books.map((b, i) => (
                <span
                  key={b.number}
                  className={cx("st-thread", b === book && "st-on")}
                  style={
                    {
                      left: `${b.at}%`,
                      height: `${kind === "volumes" ? b.volumes : b.all}%`,
                      "--st-i": i,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {started && (
            <div
              role="group"
              aria-label="Months"
              className={cx("st-points", every > 1 && "st-points-small")}
              onKeyDown={monthStop.onKeyDown}
            >
              {months.map((m, i) => {
                const words = m[kind];
                const left = i === 0 ? 0 : between(months[i - 1]?.at ?? "0", m.at);
                const next = months[i + 1];
                const right = next === undefined ? 100 : between(m.at, next.at);
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-month={m.id}
                    aria-label={words.label}
                    aria-pressed={m === month}
                    tabIndex={monthStop.tabIndex(m.id)}
                    className="st-month"
                    style={
                      {
                        left: `${String(left)}%`,
                        width: `${String(right - left)}%`,
                        "--st-i": i,
                      } as CSSProperties
                    }
                    onFocus={() => {
                      monthStop.setStop(m.id);
                    }}
                    onClick={() => {
                      onChange({ month: m === month ? undefined : m.id, volume: undefined });
                    }}
                  />
                );
              })}
              {months.map((m, i) => (
                <span
                  key={m.id}
                  aria-hidden="true"
                  className={cx("st-point", m === month && "st-on")}
                  style={
                    {
                      left: `${m.at}%`,
                      bottom: `${m[kind].height}%`,
                      "--st-i": i,
                    } as CSSProperties
                  }
                >
                  <i />
                  {saysTotal(m, i) && (
                    <span className={cx("st-point-total", m === today && "st-at-end")}>
                      {m[kind].total}
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}

          <div aria-hidden="true" className="st-month-names">
            {names.map(({ m, last, name, says }) => (
              <span key={m.id} className={cx(last && "st-at-end")} style={{ left: `${m.at}%` }}>
                {name}
                {says !== undefined && <span className="st-year">{says}</span>}
              </span>
            ))}
          </div>

          {books.length > 0 && (
            <div
              role="group"
              aria-label="Finished volumes"
              className="st-shelf"
              onKeyDown={bookStop.onKeyDown}
            >
              <span aria-hidden="true" className="st-plank" />
              {books.map((b, i) => {
                const x = places[i] ?? 0;
                const left = i === 0 ? Math.max(-12, x - 24) : (x + (places[i - 1] ?? 0)) / 2;
                const right =
                  i === books.length - 1
                    ? Math.min(width + 8, x + 24)
                    : (x + (places[i + 1] ?? 0)) / 2;
                return (
                  <button
                    key={b.number}
                    type="button"
                    data-book={b.number}
                    aria-label={b.label}
                    aria-pressed={b === book}
                    tabIndex={bookStop.tabIndex(String(b.number))}
                    className="st-book"
                    style={
                      {
                        left,
                        width: right - left,
                        "--st-x": `${String(x - left)}px`,
                        "--st-i": i,
                      } as CSSProperties
                    }
                    onFocus={() => {
                      bookStop.setStop(String(b.number));
                    }}
                    onClick={() => {
                      onChange({ volume: b === book ? undefined : b.number, month: undefined });
                    }}
                  >
                    <SmallSpine volume={b.number} image={b.image} className="st-spine" />
                    {thin && b.number % 5 === 0 && (
                      <span aria-hidden="true" className="st-book-number">
                        {b.number}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {started && (
        <div ref={infoRef} aria-live="polite" className="st-info">
          {book !== undefined ? (
            <>
              <b>{book.name}</b>
              <span>{book.words}</span>
              <Link
                to="/volumes/$number"
                params={{ number: String(book.number) }}
                className="st-link"
              >
                {book.link}
              </Link>
            </>
          ) : month !== undefined ? (
            <>
              <b>{month.title}</b>
              <span>{month[kind].words}</span>
            </>
          ) : (
            <p>
              {books.length > 0
                ? "Press a month or a book to read it here."
                : "Press a month to read it here."}
            </p>
          )}
        </div>
      )}
    </>
  );
}
