import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button as RacButton } from "react-aria-components/Button";
import { Slider, SliderThumb, SliderTrack } from "react-aria-components/Slider";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { ErrorLine, Field, fieldId, GrowingText, messageId } from "./Fields";
import type { Component, Problem, Rubric, ScorePreview, RatingValues } from "./model";
import { asText, at, flip, hundredths, tidy } from "./value";

// The rating (phase 37, picks 4B and 5B): a light to drag or a number to type for each value,
// the panel with the server's sum and score, the date, the two notes and the draft lines. The
// page works out no score: it places the lights and shows what the server answered.

/** The last answer of the live line, and whether it is for the values as they stand. */
export interface Score {
  answer?: ScorePreview;
  fresh: boolean;
}

/** The id of one value's number box: a problem's link moves the focus there. */
export const valueId = (code: string, version?: string) =>
  fieldId(version === undefined ? `rating-${code}` : `drafts-${version}-${code}`);

const allEmpty = (rubric: Rubric, values: RatingValues) =>
  rubric.components.every((c) => (values[c.code] ?? "").trim() === "");

interface RowProps {
  component: Component;
  version?: string;
  text: string;
  /** Where the server says the light and the fill are, when it answered for this value. */
  placed?: NonNullable<ScorePreview["bars"]>[number];
  error?: string;
  /** The phone and tablet: ± beside a value that can be below zero. */
  plusMinus: boolean;
  order: number;
  onText: (text: string) => void;
}

function Row({ component, version, text, placed, error, plusMinus, order, onText }: RowProps) {
  const [dragging, setDragging] = useState(false);
  const thumb = useRef<HTMLInputElement>(null);
  const min = hundredths(component.min) ?? 0;
  const max = hundredths(component.max) ?? 0;
  const value = hundredths(text);
  const set = value !== undefined;
  const held = Math.min(Math.max(value ?? 0, min), max);
  const id = valueId(component.code, version);
  const range = `${id}-range`;

  useEffect(() => {
    if (!dragging) return;
    const up = () => {
      setDragging(false);
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dragging]);
  // The slider reads its value aloud as a number of hundredths; ours says the value.
  useEffect(() => {
    thumb.current?.setAttribute("aria-valuetext", set ? asText(held) : "not set");
  });

  const zero = at(0);
  const light = !dragging && placed !== undefined ? placed.at : at(held);
  const here = at(held);
  const fill =
    !dragging && placed !== undefined
      ? { start: placed.bar.start, length: placed.bar.length, below: placed.bar.below }
      : { start: Math.min(zero, here), length: Math.abs(here - zero), below: held < 0 };
  const style = {
    "--light": light,
    "--start": fill.start,
    "--length": fill.length,
    "--from": component.span.start,
    "--wide": component.span.length,
    "--n": order,
  } as CSSProperties;

  return (
    <div className={cx("sf-rrow", error !== undefined && "sf-bad")} style={style}>
      <div className="sf-rrow-in">
        <div className="sf-rname">
          <span>{component.name}</span>
          <span id={range} className="sf-muted">
            {component.range}
          </span>
        </div>
        <div className="sf-plot" data-dragging={dragging ? "" : undefined}>
          <span className="sf-range" />
          {set && <span className={cx("sf-fill", fill.below && "sf-below")} />}
          <span className="sf-zero" />
          <div
            className="sf-slider-hold"
            onPointerDownCapture={() => {
              setDragging(true);
            }}
          >
            <Slider
              aria-label={component.name}
              minValue={min}
              maxValue={max}
              step={5}
              value={held}
              onChange={(next) => {
                if (typeof next === "number") onText(asText(next));
              }}
              onChangeEnd={(next) => {
                // A press on zero moves nothing: it still sets the value.
                if (!set && typeof next === "number") onText(asText(next));
              }}
              className="sf-slider"
            >
              <SliderTrack className="sf-hit">
                <SliderThumb className="sf-thumb" inputRef={thumb} />
              </SliderTrack>
            </Slider>
          </div>
          <span className="sf-light-layer" aria-hidden="true">
            <span className={cx("sf-light", !set && "sf-light-unset")} />
          </span>
          {plusMinus && min < 0 && (
            <RacButton
              className="sf-neg"
              aria-label={`Change ${component.name} between plus and minus`}
              onPress={() => {
                onText(flip(text));
              }}
            >
              ±
            </RacButton>
          )}
        </div>
        <input
          id={id}
          className="sf-num"
          inputMode="decimal"
          autoComplete="off"
          maxLength={20}
          aria-label={`${component.name} value`}
          aria-describedby={cx(range, error !== undefined && `${id}-message`)}
          aria-invalid={error !== undefined || undefined}
          value={text}
          onFocus={(event) => {
            event.target.select();
          }}
          onChange={(event) => {
            onText(tidy(event.target.value));
          }}
          onBlur={() => {
            // "2.4" is written out as "2.40" once the box is left.
            if (value !== undefined && text !== asText(value)) onText(asText(value));
          }}
        />
      </div>
      {error !== undefined && <ErrorLine id={`${id}-message`}>{error}</ErrorLine>}
    </div>
  );
}

function Panel({
  rubric,
  values,
  score,
  offline,
  small,
}: {
  rubric: Rubric;
  values: RatingValues;
  score: Score;
  offline: boolean;
  small?: boolean;
}) {
  const { answer, fresh } = score;
  // Offline, an old answer would be about other values: dashes, and why.
  const lost = offline && !fresh;
  const line =
    !lost && !allEmpty(rubric, values) && answer?.complete === true ? answer.line : undefined;
  const worth = answer?.worthIt === "no" ? "No" : "Yes";
  return (
    <>
      <div className={cx("sf-panel", small === true && "sf-panel-small")}>
        <div>
          <p className="sf-strong">{line === undefined ? "– + –" : answer?.sum}</p>
          <p className="sf-text2">
            Worth it: {line === undefined ? "–" : worth}
            {line !== undefined && answer?.uncappedWords !== undefined && (
              <span className="sf-muted"> · {answer.uncappedWords}</span>
            )}
          </p>
        </div>
        {!fresh && !offline && (
          <span className="sf-waiting" aria-hidden="true">
            <Icon name="spinner" className="motion-safe:animate-spin" />
          </span>
        )}
        <span className="sf-score">
          {line === undefined ? (
            <span className="sf-none">–</span>
          ) : (
            <span key={line.score.shown} className="sf-chip-in">
              <ScoreChip score={line.score} />
            </span>
          )}
        </span>
      </div>
      <p className="sf-rmessage">
        {lost ? (
          "The score is worked out when you’re back online."
        ) : answer?.message !== undefined ? (
          <>
            <Icon name="info" size={16} />
            <span>{answer.message}</span>
          </>
        ) : null}
      </p>
    </>
  );
}

export interface RowsProps {
  rubric: Rubric;
  version?: string;
  values: RatingValues;
  score: Score;
  offline: boolean;
  plusMinus: boolean;
  problems: readonly Problem[];
  onValues: (values: RatingValues) => void;
  small?: boolean;
}

/** The rows and the panel of one rubric version. */
export function Rows({
  rubric,
  version,
  values,
  score,
  offline,
  plusMinus,
  problems,
  onValues,
  small,
}: RowsProps) {
  return (
    <>
      <div className={cx("sf-rows", small === true && "sf-rows-small")}>
        {rubric.components.map((component, i) => (
          <Row
            key={component.code}
            component={component}
            version={version}
            text={values[component.code] ?? ""}
            placed={
              score.fresh ? score.answer?.bars?.find((b) => b.code === component.code) : undefined
            }
            error={problems.find((p) => p.component === component.code)?.message}
            plusMinus={plusMinus}
            order={i}
            onText={(text) => {
              onValues({ ...values, [component.code]: text });
            }}
          />
        ))}
      </div>
      <Panel rubric={rubric} values={values} score={score} offline={offline} small={small} />
    </>
  );
}

export function DateLine({
  words,
  date,
  today,
  empty,
  cleared,
  onDate,
  onClear,
  onUndoClear,
}: {
  words: string;
  date: string;
  today: string;
  /** All four values are empty: neither the date nor Clear shows. */
  empty: boolean;
  /** Just cleared: Undo clearing stands where Clear rating was. */
  cleared: boolean;
  onDate: (date: string) => void;
  onClear: () => void;
  onUndoClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (empty && !cleared) return <div className="sf-date" />;
  return (
    <div className="sf-date">
      {empty ? (
        <span />
      ) : open ? (
        <span className="sf-date-open">
          <label htmlFor="sf-rated" className="sf-text2">
            Rated on
          </label>
          <input
            id="sf-rated"
            type="date"
            className="sf-box sf-text sf-day"
            autoFocus
            max={today}
            value={date}
            onChange={(event) => {
              onDate(event.target.value);
            }}
          />
          <RacButton
            className="sf-undo"
            onPress={() => {
              setOpen(false);
            }}
          >
            Done
          </RacButton>
        </span>
      ) : (
        <RacButton
          id={fieldId("rating-date")}
          className="sf-date-words"
          aria-label={`${words}. Change the rating date`}
          onPress={() => {
            setOpen(true);
          }}
        >
          {words}
          <Icon name="pencil" size={16} />
        </RacButton>
      )}
      {cleared ? (
        <RacButton className="sf-undo" onPress={onUndoClear}>
          Undo clearing
        </RacButton>
      ) : (
        !open && (
          <RacButton className="sf-undo" onPress={onClear}>
            Clear rating
          </RacButton>
        )
      )}
    </div>
  );
}

export function Note({
  field,
  label,
  where,
  shown,
  value,
  start,
  error,
  onChange,
  onUndo,
}: {
  field: "noteUnscored" | "noteRated";
  label: string;
  where: string;
  shown: boolean;
  value: string;
  start: string;
  error?: string;
  onChange: (value: string) => void;
  onUndo?: () => void;
}) {
  return (
    <Field field={field} error={error} was={start} changedOnly onUndo={onUndo}>
      <div className="sf-note-head">
        <label className="sf-label" htmlFor={fieldId(field)}>
          {label}
        </label>
        <span className={shown ? "sf-text2" : "sf-muted"}>
          {shown ? "Shown now" : "Not shown now"}
        </span>
      </div>
      <GrowingText
        id={fieldId(field)}
        className={cx("sf-box sf-area", !shown && "sf-unshown")}
        maxLength={2000}
        value={value}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={cx(`${fieldId(field)}-where`, error !== undefined && messageId(field))}
        onChange={onChange}
      />
      <p id={`${fieldId(field)}-where`} className="sf-where">
        {where}
      </p>
    </Field>
  );
}

export function DraftLine({
  open,
  onToggle,
  ...rows
}: RowsProps & { open: boolean; onToggle: () => void }) {
  const { rubric, score, values } = rows;
  const chip =
    !allEmpty(rubric, values) && score.answer?.complete === true ? score.answer.line : undefined;
  return (
    <div className="sf-draft">
      <RacButton className="sf-more" aria-expanded={open} onPress={onToggle}>
        <span className="sf-more-words">
          <span className="sf-more-name">{rubric.label}</span>
          <span className="sf-muted"> · try-out, doesn’t count</span>
        </span>
        {chip !== undefined && <ScoreChip score={chip.score} />}
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </RacButton>
      {open && (
        <div className="sf-draft-in">
          <Rows {...rows} small />
        </div>
      )}
    </div>
  );
}
