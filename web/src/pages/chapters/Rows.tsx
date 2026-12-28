import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { cx } from "../../components/cx";
import { Icon, type IconName } from "../../components/icons";
import { Tooltip } from "../../components/Tooltip";
import type { MotionLevel } from "../../shell/prefs";
import {
  fieldId,
  moreId,
  nameOf,
  pageText,
  problemId,
  type CheckedRow,
  type Row as RowData,
} from "./model";
import { NameForm } from "./NameForm";

const glide = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/**
 * A part's length as a share of the longest. When it changes it glides from its old width
 * (scaleX, so only `transform` moves); a new one grows from the left.
 */
function LengthBar({
  share,
  motion,
  delay,
}: {
  share: string;
  motion: MotionLevel;
  delay: number;
}) {
  const bar = useRef<HTMLSpanElement>(null);
  const width = useRef<number>(undefined);
  const wait = useRef(delay);
  useLayoutEffect(() => {
    const el = bar.current;
    // jsdom has no Web Animations.
    if (el === null || typeof el.animate !== "function") return;
    const before = width.current ?? 0;
    const now = el.offsetWidth;
    width.current = now;
    if (motion === "off" || before === now || now === 0) return;
    if (motion === "reduced") {
      if (before === 0) el.animate({ opacity: [0, 1] }, { duration: 300, easing: "ease" });
      return;
    }
    el.animate(
      { transform: [`scaleX(${String(before / now)})`, "none"] },
      { duration: 500, delay: wait.current, easing: glide, fill: "backwards" },
    );
    wait.current = 0;
  }, [share, motion]);
  return (
    <span aria-hidden="true" className="ch-bar-track">
      <span ref={bar} className="ch-length" style={{ "--share": share } as CSSProperties} />
    </span>
  );
}

export interface RowProps {
  row: RowData;
  /** The server's word on it; undefined until it was asked. */
  checked: CheckedRow | undefined;
  /** Its problem's sentence, once its field has been left. */
  problem: string | undefined;
  /** Its place in the opening: rows rise one after the other, then their bars grow. */
  i: number;
  /** The page is still opening. */
  arriving: boolean;
  motion: MotionLevel;
  /** Nothing can be typed: the switch is off, or there is no connection (then `reason` says so). */
  off: boolean;
  reason: string | undefined;
  saving: boolean;
  editing: boolean;
  menuOpen: boolean;
  onStart: (start: string) => void;
  onLeft: () => void;
  onNext: () => void;
  onMenu: (button: HTMLElement) => void;
  onDone: (row: RowData) => void;
  onCancel: () => void;
}

export function Row(props: RowProps) {
  const { row, checked, problem, i, arriving, motion, off, reason, saving } = props;
  const name = checked?.name ?? nameOf(row);
  const bad = problem !== undefined;
  const more = (
    <button
      type="button"
      id={moreId(row.key)}
      className={cx("ch-more", off && "ch-off")}
      aria-label={`More for ${name}`}
      aria-haspopup="dialog"
      aria-expanded={props.menuOpen}
      aria-disabled={off || saving ? "true" : undefined}
      onClick={
        off || saving
          ? undefined
          : (e) => {
              props.onMenu(e.currentTarget);
            }
      }
    >
      <Icon name="more" />
    </button>
  );
  return (
    <li
      data-flip={row.key}
      data-rise={arriving ? "" : undefined}
      style={{ "--ch-i": i } as CSSProperties}
      className="ch-row"
    >
      {props.editing ? (
        <NameForm row={row} strip onDone={props.onDone} onCancel={props.onCancel} />
      ) : (
        <div className={cx("ch-row-in", checked?.pages !== undefined && "ch-row-long")}>
          <span className="ch-name">
            <span className="ch-strong">{name}</span>
            {row.title !== undefined && row.title !== "" && (
              <span className="ch-title">{row.title}</span>
            )}
          </span>
          <input
            id={fieldId(row.key)}
            className="ch-field ch-page-field"
            inputMode="numeric"
            enterKeyHint="next"
            autoComplete="off"
            aria-label={`${name} starts on page`}
            aria-invalid={bad ? "true" : undefined}
            aria-describedby={bad ? problemId(row.key) : undefined}
            title={reason}
            disabled={off}
            readOnly={saving}
            value={row.start}
            onChange={(e) => {
              props.onStart(pageText(e.target.value));
            }}
            onBlur={props.onLeft}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              props.onNext();
            }}
          />
          <span className="ch-size">
            {checked?.pages !== undefined && (
              <>
                <LengthBar
                  share={checked.bar}
                  motion={motion}
                  delay={arriving ? 420 + i * 80 : 0}
                />
                <span className="ch-pages">{checked.pages}</span>
              </>
            )}
          </span>
          {reason === undefined ? more : <Tooltip text={reason}>{more}</Tooltip>}
        </div>
      )}
      {bad && (
        <p id={problemId(row.key)} role="alert" className="ch-problem">
          <Icon name="alert" size={18} />
          <span>{problem}</span>
        </p>
      )}
    </li>
  );
}

export interface MenuProps {
  first: boolean;
  last: boolean;
  onEdit: () => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}

/** What ⋮ offers (picks 3B). */
export function RowMenu({ first, last, onEdit, onMove, onRemove }: MenuProps) {
  const top = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    top.current?.focus({ preventScroll: true });
  }, []);
  const item = (
    icon: IconName,
    words: string,
    onPress: () => void,
    options: { off?: boolean; danger?: boolean } = {},
  ) => (
    <li>
      <button
        ref={icon === "pencil" ? top : undefined}
        type="button"
        aria-disabled={options.off === true ? "true" : undefined}
        className={cx("ch-item", options.off === true && "ch-off", options.danger && "ch-danger")}
        onClick={options.off === true ? undefined : onPress}
      >
        <Icon name={icon} />
        <span>{words}</span>
      </button>
    </li>
  );
  return (
    <ul className="ch-menu">
      {item("pencil", "Edit name", onEdit)}
      {item(
        "arrow-up",
        "Move up",
        () => {
          onMove(-1);
        },
        { off: first },
      )}
      {item(
        "arrow-down",
        "Move down",
        () => {
          onMove(1);
        },
        { off: last },
      )}
      {item("bin", "Remove part", onRemove, { danger: true })}
    </ul>
  );
}
