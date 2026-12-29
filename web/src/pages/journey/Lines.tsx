import { useState, type CSSProperties, type MouseEvent } from "react";
import type { JourneyView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { formatWhole } from "../../format/format";
import { SmallSpine } from "../volumes/SmallSpine";

type Arc = Schemas["JourneyArc"];
type Day = Schemas["JourneyDay"];

/** A place on the picture, in percent of its width, as the server worked it out. */
const at = (percent: string): string => `${percent}%`;

/** When something comes in at the opening: with this day of the journey. */
const on = (day: number): CSSProperties => ({ "--jn-d": day }) as CSSProperties;

/**
 * The picture (phase 49, Bobi's picks): a line per arc that has started, the oldest on top, on one
 * scale. Every place, width and word comes ready; the drawing is decoration, and the buttons over
 * it say what it shows (phase 50): on a wide screen a spine, a booklet or a day, with a finger the
 * whole stretch.
 */
export function Lines({
  view,
  open,
  wide,
  marked,
  onOpen,
  onDay,
}: {
  view: JourneyView;
  /** The id of what is open under the picture. */
  open: string;
  /** A mouse's screen: a day can be pressed in the picture itself. */
  wide: boolean;
  /** The day whose window hangs from the picture. */
  marked: number | undefined;
  onOpen: (id: string) => void;
  onDay: (day: number) => void;
}) {
  return (
    <ol
      aria-label="Your arcs"
      className={cx("jn-lines", view.low && "jn-low")}
      style={{ "--jn-w": view.dayWidth } as CSSProperties}
    >
      {view.arcs.map((arc) => (
        <li key={arc.id} className="jn-line">
          <button
            type="button"
            aria-label={arc.label}
            aria-current={open === arc.id ? "true" : undefined}
            className="jn-name"
            style={on(arc.days[0]?.day ?? 1)}
            onClick={() => {
              onOpen(arc.id);
            }}
          >
            {arc.name}
          </button>
          <div aria-hidden="true" className="jn-days">
            <Days arc={arc} />
            {arc.breaks.map((b) => (
              <Break key={b.day} of={b} />
            ))}
            {arc.blocks.map((block) => (
              <Start key={block.id} block={block} />
            ))}
            <End arc={arc} view={view} />
          </div>
          <div className="jn-over">
            {wide && view.started && <Slider arc={arc} marked={marked} onDay={onDay} />}
            {arc.blocks.map((block) => (
              <Stretch
                key={block.id}
                block={block}
                wide={wide}
                open={open === block.id}
                onOpen={onOpen}
              />
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The button of a volume or of side stories, and the outline round the open one. */
function Stretch({
  block,
  wide,
  open,
  onOpen,
}: {
  block: Schemas["JourneyBlock"];
  wide: boolean;
  open: boolean;
  onOpen: (id: string) => void;
}) {
  const place = { "--jn-at": at(block.at), "--jn-span": at(block.width) } as CSSProperties;
  return (
    <>
      {open && (
        <span
          aria-hidden="true"
          className={cx("jn-outline", block.kind === "side" && "jn-outline-side")}
          style={place}
        />
      )}
      <button
        type="button"
        aria-label={block.label}
        aria-current={open ? "true" : undefined}
        data-block={block.id}
        className={cx("jn-hit", wide ? "jn-hit-start" : "jn-hit-stretch", `jn-hit-${block.kind}`)}
        style={place}
        onClick={() => {
          onOpen(block.id);
        }}
      >
        {wide && (
          <span aria-hidden="true" className="jn-tip jn-tip-over">
            {block.label.replace(", ", " · ")}
          </span>
        )}
      </button>
    </>
  );
}

const steps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
  PageUp: -30,
  PageDown: 30,
};

/** The arc's day under the mouse: the last one that starts at or before it. */
function dayUnder(arc: Arc, track: HTMLElement, x: number): Day | undefined {
  const box = track.getBoundingClientRect();
  const percent = ((x - box.left) * 100) / box.width;
  return arc.days.findLast((day) => Number(day.at) <= percent) ?? arc.days[0];
}

/**
 * The days of an arc, as one stop for the keyboard: the arrow keys move a day or a week, Enter
 * opens the day. Resting on a day says its date and pages; a press opens its window.
 */
function Slider({
  arc,
  marked,
  onDay,
}: {
  arc: Arc;
  marked: number | undefined;
  onDay: (day: number) => void;
}) {
  const first = arc.days[0]?.day ?? 1;
  const last = arc.days.at(-1)?.day ?? 1;
  const [now, setNow] = useState(last);
  const [tip, setTip] = useState(false);
  const day = arc.days.find((d) => d.day === now) ?? arc.days.at(-1);
  const under = (e: MouseEvent<HTMLElement>) => {
    const over = e.currentTarget.parentElement;
    return over === null ? undefined : dayUnder(arc, over, e.clientX);
  };
  const mark = arc.days.find((d) => d.day === marked);
  if (day === undefined) return null;
  return (
    <>
      <div
        role="slider"
        tabIndex={0}
        aria-label={`Days of ${arc.name}`}
        aria-valuemin={first}
        aria-valuemax={last}
        aria-valuenow={day.day}
        aria-valuetext={`${day.short}, ${day.said}`}
        data-days={arc.id}
        className="jn-slider"
        style={{ width: at(arc.end) }}
        onPointerMove={(e) => {
          const over = under(e);
          if (over === undefined) return;
          setNow(over.day);
          setTip(true);
        }}
        onPointerLeave={() => {
          setTip(false);
        }}
        onFocus={(e) => {
          setTip(e.currentTarget.matches(":focus-visible"));
        }}
        onBlur={() => {
          setTip(false);
        }}
        onClick={(e) => {
          const over = under(e);
          if (over !== undefined) onDay(over.day);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onDay(day.day);
            return;
          }
          const step = steps[e.key];
          const next =
            e.key === "Home"
              ? first
              : e.key === "End"
                ? last
                : step === undefined
                  ? null
                  : now + step;
          if (next === null) return;
          e.preventDefault();
          setNow(Math.max(first, Math.min(last, next)));
          setTip(true);
        }}
      />
      {tip && marked === undefined && (
        <span aria-hidden="true" className="jn-tip jn-tip-day" style={{ left: at(day.at) }}>
          <strong>{day.short}</strong> {day.said}
        </span>
      )}
      {mark !== undefined && (
        <span
          aria-hidden="true"
          data-mark={mark.day}
          className="jn-mark"
          style={{ left: at(mark.at) }}
        />
      )}
    </>
  );
}

/** The days of a line: a volume's tall, side stories' half as tall, a day not read flat. */
function Days({ arc }: { arc: Arc }) {
  return (
    <svg className="jn-svg">
      {arc.days.map((day) => (
        <g key={day.day} style={on(day.day)}>
          <Column day={day} />
          {day.finished && (
            <svg x={at(day.at)} className="jn-light-place">
              <circle className="jn-light" />
            </svg>
          )}
        </g>
      ))}
    </svg>
  );
}

function Column({ day }: { day: Day }) {
  const shade = day.shade - 1;
  if (day.kind === "cut" || day.kind === "today") return null;
  if (day.kind === "none") return <rect x={at(day.at)} className="jn-day jn-flat" />;
  return (
    <>
      {day.kind !== "side" && (
        <rect
          x={at(day.at)}
          rx="1"
          className="jn-day jn-tall"
          style={{ fill: volumeShades[shade] }}
        />
      )}
      {day.kind !== "volume" && (
        <rect
          x={at(day.at)}
          rx="1"
          className="jn-day jn-half"
          style={{ fill: sideShades[shade] }}
        />
      )}
    </>
  );
}

const volumeShades = ["var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)"];
const sideShades = [
  "var(--heat-side-1)",
  "var(--heat-side-2)",
  "var(--heat-side-3)",
  "var(--heat-side-4)",
];

/** A break of 7 days or more, cut short: a flat line with a cut mark, and its length above. */
function Break({ of }: { of: Schemas["JourneyBreak"] }) {
  return (
    <div className="jn-break" style={{ left: at(of.at), width: at(of.width), ...on(of.day) }}>
      <span className="jn-break-words">
        <span className="jn-break-long">
          {of.words}
          {of.now && <span className="jn-break-now"> so far</span>}
        </span>
        <span className="jn-break-short">{of.short}</span>
      </span>
      <span className="jn-break-line">
        <svg viewBox="0 0 12 12" width="12" height="12">
          <path d="M1 11 4.5 1M7.5 11 11 1" />
        </svg>
      </span>
    </div>
  );
}

/** Where a volume starts stands its spine; where side stories start, a small lilac booklet. */
function Start({ block }: { block: Schemas["JourneyBlock"] }) {
  if (block.kind === "volume") {
    return (
      <span className="jn-spine" style={{ left: at(block.at), ...on(block.day) }}>
        <SmallSpine volume={block.number} image={block.image} reading={block.reading} />
      </span>
    );
  }
  return <span className="jn-booklet" style={{ left: at(block.at), ...on(block.day) }} />;
}

/** After the last day: its length; on his own line today's ring and the next book. */
function End({ arc, view }: { arc: Arc; view: JourneyView }) {
  const next = arc.current ? view.next : undefined;
  return (
    <div className={cx("jn-end", arc.current && "jn-end-now")} style={{ left: at(arc.end) }}>
      {arc.current && view.waiting && <span className="jn-ring" />}
      {next !== undefined && (
        <>
          <span className="jn-next">
            <span>{formatWhole(next.number)}</span>
          </span>
          <span className="jn-next-words">
            {next.name}
            <br />
            {next.words}
          </span>
        </>
      )}
      {arc.words !== undefined && (
        <span className="jn-words" style={on(arc.days.at(-1)?.day ?? 1)}>
          {arc.words}
        </span>
      )}
    </div>
  );
}

/** One quiet line that says what the marks are. */
export function Key() {
  return (
    <ul aria-label="What the marks mean" className="jn-key">
      <li>
        <i aria-hidden="true" className="jn-key-tall" />
        Volume
      </li>
      <li>
        <i aria-hidden="true" className="jn-key-half" />
        Side stories
      </li>
      <li>
        <i aria-hidden="true" className="jn-key-flat" />
        Not read
      </li>
      <li>
        <span aria-hidden="true" className="jn-key-shades">
          {volumeShades.map((fill) => (
            <i key={fill} style={{ background: fill }} />
          ))}
        </span>
        More pages
      </li>
      <li>
        <i aria-hidden="true" className="jn-key-light" />
        Chapter finished
      </li>
    </ul>
  );
}
