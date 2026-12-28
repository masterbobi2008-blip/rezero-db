import type { CSSProperties } from "react";
import type { JourneyView, Schemas } from "../../api/client";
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
 * scale. Every place, width and word comes ready; the drawing is decoration, and the buttons on it
 * say what it shows.
 */
export function Lines({
  view,
  open,
  onOpen,
}: {
  view: JourneyView;
  /** The id of what is open under the picture. */
  open: string;
  onOpen: (id: string) => void;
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
        </li>
      ))}
    </ol>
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
  if (block.booklet === undefined) return null;
  return <span className="jn-booklet" style={{ left: at(block.booklet), ...on(block.day) }} />;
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
