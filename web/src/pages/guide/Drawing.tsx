import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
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
        <>
          <div className="gd-row">
            {marks.map((mark) =>
              mark.look === "away" ? (
                <i key="away" className="gd-away" style={place(mark)} />
              ) : (
                <span
                  key={mark.at}
                  className={cx("gd-piece", mark.look === "dashed" && "gd-dashed")}
                  style={place(mark)}
                >
                  <b>{mark.label}</b>
                </span>
              ),
            )}
          </div>
          {marks.some((mark) => mark.under !== undefined) && (
            <div className="gd-names">
              {marks.map(
                (mark) =>
                  mark.under !== undefined && (
                    <span key={mark.at} style={place(mark)}>
                      {mark.under}
                    </span>
                  ),
              )}
            </div>
          )}
        </>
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
    case "scale":
      return <Scale drawing={drawing} />;
    case "steps":
      return (
        <div className="gd-stairs">
          {marks.map((mark) => (
            <i
              key={mark.at}
              className="gd-piece"
              style={{ "--gd-at": mark.at, "--gd-high": mark.size } as CSSProperties}
            />
          ))}
        </div>
      );
    case "shelf":
      return <Shelf marks={marks} counted={drawing.more === true} />;
    case "met":
      return <Met before={marks[0]} after={marks[1]} />;
    case "sheet":
      return <Copy />;
    case "covers":
      return (
        <div className="gd-three">
          {marks.map((mark) => (
            <span key={mark.label}>
              {mark.look === "dashed" ? (
                <span className="gd-piece gd-dashed">
                  <b>{mark.label}</b>
                </span>
              ) : (
                <i className="gd-cover" />
              )}
              <span>{mark.under}</span>
            </span>
          ))}
        </div>
      );
  }
}

/** 0 to 10: the other version's score over the line, today's chip under it, the way between thick. */
function Scale({ drawing: { marks, whole, flip } }: { drawing: Drawing }) {
  return (
    <div className="gd-ruler">
      <i className="gd-rule" />
      {[0, 50, 100].map((at) => (
        <i key={at} className="gd-tick" style={{ "--gd-at": at } as CSSProperties} />
      ))}
      {marks.map((mark) =>
        mark.look === "way" ? (
          <i key="way" className="gd-way" style={place(mark)} />
        ) : mark.look === "older" ? (
          <div key="older" className="gd-over" style={place(mark)}>
            <i className="gd-stem" />
            <b className="gd-older">{mark.label}</b>
            <b className={cx("gd-moved", flip === true && "gd-flip")}>{whole}</b>
          </div>
        ) : (
          mark.score !== undefined && (
            <div key="now" className="gd-below" style={place(mark)}>
              <i className="gd-stem" />
              <span className="gd-now">
                <ScoreChip score={mark.score} size="compact" hint={false} />
              </span>
            </div>
          )
        ),
      )}
    </div>
  );
}

/** The volumes as spines and the side stories after each as thin dashed ones. */
function Shelf({ marks, counted }: { marks: readonly Mark[]; counted: boolean }) {
  return (
    <div className="gd-books">
      {marks.map((mark) => [
        <span key={mark.at} className="gd-piece gd-spine" style={place(mark)}>
          <b>{mark.label}</b>
        </span>,
        counted
          ? mark.stories !== 0 && (
              <span
                key={`${mark.at} stories`}
                className="gd-piece gd-dashed gd-block"
                style={place(mark)}
              >
                <b>{mark.stories}</b>
              </span>
            )
          : Array.from({ length: mark.stories ?? 0 }, (_, i) => (
              <span
                key={`${mark.at} ${i}`}
                className="gd-piece gd-dashed gd-thin"
                style={place(mark)}
              />
            )),
      ])}
    </div>
  );
}

/** The app and its copy, an arrow each way; a very narrow drawing has shorter words. */
function Copy() {
  const words = (wide: string, narrow: string) => (
    <>
      <span className="gd-wide">{wide}</span>
      <span className="gd-narrow">{narrow}</span>
    </>
  );
  return (
    <div className="gd-copy">
      <span className="gd-piece">
        <b>The app</b>
      </span>
      <div>
        <p>{words("after every change", "each change")}</p>
        <i className="gd-to" />
        <i className="gd-back" />
        <p>{words("only what you tick", "what you tick")}</p>
      </div>
      <span className="gd-piece">
        <b>{words("Your sheet", "Sheet")}</b>
      </span>
    </div>
  );
}

/** A name before and after it is met; the name itself is only the word for one. */
function Met({ before, after }: { before?: Mark; after?: Mark }) {
  return (
    <div className="gd-meeting">
      <span className="gd-unmet">{before?.label}</span>
      <Icon name="arrow-right" size={22} />
      <span className="gd-piece">
        <i>{after?.label?.charAt(0)}</i>
        <b>{after?.label}</b>
      </span>
      <span>{before?.under}</span>
      <span />
      <span>{after?.under}</span>
    </div>
  );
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
