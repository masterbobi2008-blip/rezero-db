import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { hasDrawn, markDrawn } from "./address";

type Drawing = Schemas["GuideDrawing"];
type Mark = Schemas["GuideMark"];

const place = (mark: Mark): CSSProperties =>
  ({ "--gd-at": mark.at, "--gd-size": mark.size }) as CSSProperties;

/**
 * A topic's example as a small drawing (2C). Every place is a percent from the server; this only
 * stretches it to the width there is. It builds itself from left to right the first time it is in
 * sight, once per visit (13). Hidden from screen readers: the line of maths and the sentences say
 * it all.
 */
export function TopicDrawing({ topic, drawing }: { topic: string; drawing: Drawing }) {
  const root = useRef<HTMLDivElement>(null);
  const [built, setBuilt] = useState<"done" | "waits" | "builds">(() =>
    hasDrawn(topic) || typeof IntersectionObserver === "undefined" ? "done" : "waits",
  );
  useEffect(() => {
    const part = root.current;
    if (built !== "waits" || part === null) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        markDrawn(topic);
        setBuilt("builds");
      },
      { threshold: 0.35 },
    );
    seen.observe(part);
    return () => {
      seen.disconnect();
    };
  }, [built, topic]);
  return (
    <div
      ref={root}
      aria-hidden="true"
      className={cx("gd-drawing", `gd-${drawing.kind}`, built !== "done" && `gd-${built}`)}
      style={{ "--gd-count": drawing.marks.length } as CSSProperties}
    >
      <Shape drawing={drawing} />
      {(drawing.from !== undefined || drawing.to !== undefined) && (
        <p className="gd-ends">
          <span>{drawing.from}</span>
          <span>{drawing.to}</span>
        </p>
      )}
      {drawing.key !== undefined && <p className="gd-key">{drawing.key}</p>}
    </div>
  );
}

function Shape({ drawing }: { drawing: Drawing }) {
  const { kind, marks } = drawing;
  switch (kind) {
    case "line":
      return (
        <div className="gd-track">
          {drawing.to !== undefined && <i className="gd-rule" />}
          {marks.map((mark) => (
            <i key={mark.at} className="gd-tick" style={place(mark)} />
          ))}
          <i className="gd-end" style={{ "--gd-at": 0 } as CSSProperties} />
          {drawing.to !== undefined && (
            <i className="gd-end" style={{ "--gd-at": 100 } as CSSProperties} />
          )}
        </div>
      );
    case "pieces":
      return (
        <div className="gd-row">
          {marks.map((mark) => (
            <span
              key={mark.at}
              className={cx("gd-piece", mark.look === "dashed" && "gd-dashed")}
              style={place(mark)}
            >
              <b>{mark.label}</b>
            </span>
          ))}
        </div>
      );
    case "pace":
      return (
        <>
          <div className="gd-whole gd-piece">
            <b>{drawing.whole}</b>
          </div>
          <Boxes marks={marks} more={drawing.more === true} />
        </>
      );
    case "bars":
      return (
        <div className="gd-week">
          {marks.map((mark) => (
            <span key={mark.at} className="gd-day" style={place(mark)}>
              <b>{mark.label}</b>
              <i className={mark.look === "rest" ? "gd-none" : "gd-piece"} />
              <span>{mark.under}</span>
            </span>
          ))}
        </div>
      );
    case "dots":
      return <Dots marks={marks} ring={drawing.ring} />;
  }
}

/** A day's share as one box each: a few, then "…" and the last. A narrow drawing holds fewer. */
function Boxes({ marks, more }: { marks: readonly Mark[]; more: boolean }) {
  const last = marks.length - 1;
  return (
    <div
      className="gd-boxes"
      data-many={marks.length > 6 || undefined}
      data-more={more || undefined}
    >
      {marks.map((mark, i) => [
        i === last && last > 0 && (
          <span key="more" className="gd-more">
            …
          </span>
        ),
        <span key={mark.at} className="gd-piece" style={place(mark)}>
          <b>{mark.label}</b>
        </span>,
      ])}
    </div>
  );
}

function Dots({ marks, ring }: { marks: readonly Mark[]; ring?: Mark }) {
  return (
    <div className="gd-days">
      {ring !== undefined && (
        <p className="gd-ring-words" style={place(ring)}>
          {ring.label}
        </p>
      )}
      <div className="gd-dot-row">
        {marks.map((mark) => (
          <span key={mark.at} className="gd-cell" style={place(mark)}>
            <i className={cx("gd-dot", mark.look !== undefined && `gd-${mark.look}`)} />
          </span>
        ))}
        {ring !== undefined && <i className="gd-ring" style={place(ring)} />}
      </div>
    </div>
  );
}
