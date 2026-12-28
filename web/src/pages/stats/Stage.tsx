import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { StatsView } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon, type IconName } from "../../components/icons";
import { glideTo } from "../journey/glide";
import {
  fromAt,
  kindOf,
  showOf,
  windowAt,
  type Change,
  type Chart,
  type Kind,
  type StatsSearch,
} from "./address";
import { AsTable } from "./AsTable";
import { useAs, type As } from "./device";
import { GroupPanel, WeekPanel } from "./Panels";
import { NoScores, ScoresChart } from "./Scores";
import { TotalChart } from "./Total";
import { WeeksChart } from "./Weeks";

const charts: readonly Chart[] = ["weeks", "total", "scores"];
const kinds: readonly { kind: Kind; label: string }[] = [
  { kind: "all", label: "Everything" },
  { kind: "volumes", label: "Volumes" },
  { kind: "side", label: "Side stories" },
];
const ways: readonly { as: As; label: string; icon: IconName }[] = [
  { as: "chart", label: "Chart", icon: "stats" },
  { as: "table", label: "Table", icon: "table" },
];

/** The three buttons (3B): each a small picture of its own chart. They are tabs. */
function Tabs({
  view,
  chart,
  size,
  onChart,
}: {
  view: StatsView;
  chart: Chart;
  size: Size;
  onChart: (chart: Chart) => void;
}) {
  const names = {
    weeks: size === "phone" ? "Weeks" : "Pages per week",
    total: size === "phone" ? "Total" : "Total pages",
    scores: "Scores",
  };
  const { average } = view.scores;
  const says = {
    weeks: view.best,
    total: view.soFar,
    scores: average === undefined ? undefined : `${average} average`,
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const here = charts.indexOf(chart);
    const to = {
      ArrowLeft: charts[here - 1] ?? "scores",
      ArrowRight: charts[here + 1] ?? "weeks",
      Home: "weeks",
      End: "scores",
    }[e.key] as Chart | undefined;
    if (to === undefined) return;
    e.preventDefault();
    onChart(to);
    e.currentTarget.querySelector<HTMLElement>(`#st-tab-${to}`)?.focus({ preventScroll: true });
  };
  return (
    <div role="tablist" aria-label="Charts" className="st-tabs" onKeyDown={onKeyDown}>
      {charts.map((c, i) => (
        <button
          key={c}
          type="button"
          role="tab"
          id={`st-tab-${c}`}
          aria-controls="st-stage"
          aria-selected={c === chart}
          tabIndex={c === chart ? 0 : -1}
          style={{ "--st-i": i } as CSSProperties}
          onClick={() => {
            onChart(c);
          }}
        >
          <span className="st-tab-words">
            <span>{names[c]}</span>
            {size === "laptop" && says[c] !== undefined && <small>{says[c]}</small>}
          </span>
          <Mini view={view} chart={c} />
        </button>
      ))}
    </div>
  );
}

/** A chart as a drawing without words. */
function Mini({ view, chart }: { view: StatsView; chart: Chart }) {
  const weeks = view.weeks.weeks;
  if (chart === "scores") {
    const none = view.scores.scored === undefined;
    return (
      <span aria-hidden="true" className="st-mini st-mini-scores">
        {view.scores.groups.map((g) => (
          <i
            key={g.key}
            style={
              none
                ? undefined
                : { width: `${g.share}%`, background: `var(--band-${String(g.band)})` }
            }
          />
        ))}
      </span>
    );
  }
  if (!view.started) return <span aria-hidden="true" className="st-mini st-mini-none" />;
  if (chart === "total") {
    return (
      <span aria-hidden="true" className="st-mini">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="st-drawing">
          <polyline points={view.total.all} vectorEffect="non-scaling-stroke" />
        </svg>
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="st-mini st-mini-weeks"
      style={{ "--st-count": weeks.length } as CSSProperties}
    >
      {weeks.map((w) => (
        <i
          key={w.monday}
          className={cx(w.all.pages === "0" && "st-flat")}
          style={{ height: `${w.all.height}%` }}
        />
      ))}
    </span>
  );
}

type Size = "laptop" | "tablet" | "phone";

const words = (kind: Kind) =>
  kind === "volumes" ? " of volumes" : kind === "side" ? " of side stories" : "";

/** One stage, three charts (1C): the buttons, the chart's head, the chart, and what is open beside it. */
export function Stage({
  view,
  search,
  size,
  smooth,
  arriving,
  onChange,
}: {
  view: StatsView;
  search: StatsSearch;
  size: Size;
  /** Scrolling may glide (Motion Full). */
  smooth: boolean;
  /** The full opening is playing, so the bars grow. */
  arriving: boolean;
  onChange: Change;
}) {
  const root = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  const info = useRef<HTMLDivElement>(null);
  const focusOn = useRef<string | undefined>(undefined);
  const [as, setAs] = useAs();
  // The scores have no switch; what was chosen before them comes back after them.
  const [show, setShow] = useState(search.show);

  const { started } = view;
  const chart = search.chart ?? "weeks";
  const scored = view.scores.scored !== undefined;
  const drawable = chart === "scores" ? scored : started;
  const table = as === "table" && drawable;
  const kind = chart === "scores" || table ? "all" : kindOf(search.show);

  const weeks = view.weeks.weeks;
  const openWeek =
    chart === "weeks" && started ? weeks.findIndex((w) => w.monday === search.week) : -1;
  const at = windowAt(weeks, search.from, openWeek);
  const month =
    chart === "total" ? view.total.months.find((m) => m.id === search.month) : undefined;
  const book =
    chart === "total" && kind !== "side" && month === undefined
      ? view.total.books.find((b) => b.number === search.volume)
      : undefined;
  const group =
    chart === "scores"
      ? view.scores.groups.find((g) => g.key === search.group && g.count > 0)
      : undefined;
  const week = weeks[openWeek];

  const long = weeks.some((w) => w.window !== undefined);
  const newest = weeks[at + 1]?.window === undefined;
  const title =
    chart === "scores"
      ? "Scores of the side stories"
      : chart === "total"
        ? `Total pages${words(kind)} at the end of each month`
        : `Pages${words(kind)} per week${
            !long || table ? "" : newest ? ", last 26 weeks" : `, ${weeks[at]?.window ?? ""}`
          }`;

  // Another chart, or another thing counted, plays the chart in; the page's arrival does it once.
  const drawn = `${chart} ${kind} ${table ? "table" : "chart"}`;
  const [was, setWas] = useState(drawn);
  const [changed, setChanged] = useState(false);
  if (was !== drawn) {
    setWas(drawn);
    setChanged(true);
  }

  // What the arrows or a closed panel leave the focus on, once it is there.
  useEffect(() => {
    if (focusOn.current === undefined) return;
    const next = root.current?.querySelector<HTMLElement>(focusOn.current);
    if (next === undefined || next === null) return;
    focusOn.current = undefined;
    next.focus({ preventScroll: true });
  });

  // What opened is brought into sight, but not what the address had open on arrival.
  const opened = table ? "" : (week?.monday ?? group?.key ?? month?.id ?? book?.name ?? "");
  const shown = useRef(opened);
  useEffect(() => {
    if (shown.current === opened) return;
    shown.current = opened;
    const part = panel.current ?? info.current;
    if (opened === "" || part === null || size === "laptop") return;
    glideTo(part, smooth, { enough: 900, above: size === "phone" ? 20 : 76 });
  }, [opened, smooth, size]);

  const close = () => {
    if (week !== undefined) focusOn.current = `[data-week="${week.monday}"]`;
    else if (group !== undefined) focusOn.current = `[data-group="${group.key}"]`;
    else if (month !== undefined) focusOn.current = `[data-month="${month.id}"]`;
    else if (book !== undefined) focusOn.current = `[data-book="${String(book.number)}"]`;
    onChange({
      week: undefined,
      from: fromAt(weeks, at),
      group: undefined,
      month: undefined,
      volume: undefined,
    });
  };
  const closeOn = useRef(close);
  useEffect(() => {
    closeOn.current = close;
  });
  useEffect(() => {
    if (opened === "") return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) closeOn.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [opened]);

  const goTo = (place: number) => {
    const next = weeks[place];
    if (next === undefined) return undefined;
    return () => {
      onChange({ week: next.monday, from: fromAt(weeks, windowAt(weeks, search.from, place)) });
    };
  };

  const beside = !table && (week !== undefined || group !== undefined);
  return (
    <>
      <Tabs
        view={view}
        chart={chart}
        size={size}
        onChart={(next) => {
          if (next === chart) return;
          onChange(
            {
              chart: next === "weeks" ? undefined : next,
              show: next === "scores" ? undefined : show,
              week: undefined,
              from: undefined,
              month: undefined,
              volume: undefined,
              group: undefined,
            },
            true,
          );
        }}
      />
      <section
        ref={root}
        id="st-stage"
        role="tabpanel"
        aria-labelledby={`st-tab-${chart}`}
        className="st-stage"
      >
        <div className="st-head">
          <h2>{title}</h2>
          {chart === "scores" && scored && !(size === "phone" && table) && (
            <span className="st-scored">{view.scores.scored}</span>
          )}
          {chart !== "scores" && started && !table && (
            <div role="group" aria-label="What is counted" className="st-switch st-kinds">
              {kinds.map((k) => (
                <button
                  key={k.kind}
                  type="button"
                  aria-pressed={k.kind === kind}
                  onClick={() => {
                    setShow(showOf(k.kind));
                    onChange({
                      show: showOf(k.kind),
                      // Side stories have no books on the shelf.
                      ...(k.kind === "side" && { volume: undefined }),
                    });
                  }}
                >
                  {k.label}
                </button>
              ))}
            </div>
          )}
          {drawable && (
            <div role="group" aria-label="Show as" className="st-switch st-ways">
              {ways.map((way) => (
                <button
                  key={way.as}
                  type="button"
                  aria-label={way.label}
                  title={way.label}
                  aria-pressed={way.as === as}
                  onClick={() => {
                    setAs(way.as);
                  }}
                >
                  <Icon name={way.icon} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div
          className={cx(
            "st-body",
            beside && "st-beside",
            chart === "total" && !table && "st-body-total",
          )}
        >
          <div key={drawn} className={cx("st-drawn", (arriving || changed) && "st-plays")}>
            {chart === "scores" && !scored ? (
              <NoScores />
            ) : table ? (
              <AsTable view={view} chart={chart} caption={title} phone={size === "phone"} />
            ) : chart === "weeks" ? (
              <WeeksChart
                weeks={view.weeks}
                kind={kind}
                open={openWeek}
                at={at}
                onChange={onChange}
                onFocusNext={(selector) => {
                  focusOn.current = selector;
                }}
                tips={size === "laptop"}
                started={started}
              />
            ) : chart === "total" ? (
              <TotalChart
                total={view.total}
                kind={kind}
                month={month}
                book={book}
                long={long}
                phone={size === "phone"}
                started={started}
                onChange={onChange}
                infoRef={info}
              />
            ) : (
              <ScoresChart scores={view.scores} open={group} onChange={onChange} />
            )}
            {!started && chart !== "scores" && (
              <p className="st-first-words">
                Your first session draws the first {chart === "weeks" ? "bar" : "line"}.
              </p>
            )}
          </div>
          {!table && week !== undefined && (
            <WeekPanel
              ref={panel}
              week={week}
              kind={kind}
              onGo={{ before: goTo(openWeek - 1), after: goTo(openWeek + 1) }}
              onClose={close}
            />
          )}
          {!table && group !== undefined && (
            <GroupPanel ref={panel} group={group} onClose={close} />
          )}
        </div>
      </section>
    </>
  );
}
