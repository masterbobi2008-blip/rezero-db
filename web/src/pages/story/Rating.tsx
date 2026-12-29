import type { CSSProperties } from "react";
import { cx } from "../../components/cx";
import { InfoIcon } from "../../components/InfoIcon";
import { ScoreChip } from "../../components/ScoreChip";
import type { ComponentRow, OtherVersion, Rating, Span } from "./model";

// The Rating tab (picks 7 to 9): the score built up like a sum, with every component's bar on
// one −3 to +5 scale and a zero line through them, then the other versions.

const at = (span: Span) => ({ "--start": span.start, "--length": span.length }) as CSSProperties;

function Row({ row, i }: { row: ComponentRow; i: number }) {
  return (
    <div className="st-comp">
      <p>
        <span>{row.name}</span>
        <span className="st-muted">{row.range}</span>
      </p>
      <span aria-hidden="true" className="st-plot">
        <span className="st-range" style={at(row.rangeSpan)} />
        {row.bar !== undefined && (
          <span
            className={cx("st-bar", row.bar.below && "st-bar-below")}
            style={{ ...at(row.bar), "--i": i } as CSSProperties}
          />
        )}
        <span className="st-zero" />
      </span>
      <p className="st-value">{row.value}</p>
    </div>
  );
}

export function RatingPart({
  rating,
  noteUnscored,
  from,
}: {
  rating: Rating | undefined;
  /** The note that stands where the score would be, while the story has none. */
  noteUnscored?: string | undefined;
  /** This story, for the way back from How it's calculated. */
  from: string;
}) {
  const note = noteUnscored !== undefined && <p className="st-note">{noteUnscored}</p>;
  return (
    <section className="st-part" aria-labelledby="st-rating">
      <div className="st-head">
        <h2 id="st-rating">Rating</h2>
        {rating !== undefined && <span className="st-muted">{rating.version}</span>}
      </div>
      {rating === undefined ? (
        note || <p className="st-text2">Not rated yet. You can rate it on the edit page.</p>
      ) : (
        <>
          <div aria-hidden="true" className="st-comp st-axis">
            <p />
            <span className="st-plot">
              <span className="st-axis-min">−3</span>
              <span className="st-axis-zero">0</span>
              <span className="st-axis-max">+5</span>
            </span>
            <p />
          </div>
          {rating.parts.map((row, i) => (
            <Row key={row.code} row={row} i={i} />
          ))}
          {rating.yield !== undefined && (
            <p className="st-sum">
              <span>
                Yield <span className="st-muted">from the three above</span>
              </span>
              <span>{rating.yield}</span>
            </p>
          )}
          {rating.craft !== undefined && <Row row={rating.craft} i={3} />}
          {rating.uncapped !== undefined && (
            <p className="st-sum">
              <span>
                Yield plus Craft <span className="st-muted">uncapped</span>
              </span>
              <strong>{rating.uncapped}</strong>
            </p>
          )}
          <div className="st-total">
            <div>
              <p className="st-strong">
                {rating.total?.worthIt ?? "No score yet"}
                {rating.info !== undefined && <InfoIcon info={rating.info} from={from} />}
              </p>
              {rating.total?.capped !== undefined && (
                <p className="st-text2">{rating.total.capped}</p>
              )}
              {rating.noScore !== undefined && <p className="st-text2">{rating.noScore}</p>}
              {note}
            </div>
            {rating.total !== undefined && (
              <span className="st-big">
                <ScoreChip score={rating.total.score} />
              </span>
            )}
          </div>
          <p className="st-muted">{rating.ratedOn}</p>
        </>
      )}
    </section>
  );
}

export function OthersPart({
  others,
  note,
  from,
}: {
  others: readonly OtherVersion[];
  note: string | undefined;
  from: string;
}) {
  if (others.length === 0 && note === undefined) return null;
  return (
    <div className="st-part st-others">
      {others.length > 0 && (
        <div>
          <h3 className="st-h3">Other versions</h3>
          <ul>
            {others.map((other) => (
              <li key={other.code} className="st-version">
                <p>
                  <strong>{other.code}</strong>
                  <span className="st-tag">{other.tag}</span>
                  <span className="st-shift">
                    <span aria-hidden="true">{other.shift}</span>
                    <span className="sr-only">{other.shiftSaid}</span>
                    {other.info !== undefined && <InfoIcon info={other.info} from={from} />}
                  </span>
                  {other.score !== undefined && <ScoreChip score={other.score} size="compact" />}
                </p>
                <p className="st-text2">{other.values}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {note !== undefined && (
        <div>
          <h3 className="st-label">Rating note</h3>
          <p>{note}</p>
        </div>
      )}
    </div>
  );
}
