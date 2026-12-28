import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button as RacButton } from "react-aria-components/Button";
import { Input } from "react-aria-components/Input";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { controlClass } from "../../components/Field";
import { Icon } from "../../components/icons";
import { Tooltip } from "../../components/Tooltip";
import { Change } from "../story/parts";
import type { Outcome } from "./actions";
import type { Marks } from "./hooks";
import type { Item } from "./model";

export const backOnline = "when you’re back online";

/** Words that can be pressed to change them (a page count, the pace): a dashed line under them. */
export function Dashed({
  label,
  off,
  reason,
  onPress,
  className,
  children,
  ...rest
}: {
  label?: string;
  off: boolean;
  reason: string;
  onPress: () => void;
  className?: string;
  children: ReactNode;
  "aria-expanded"?: boolean;
  "data-do"?: string;
}) {
  const button = (
    <RacButton
      {...rest}
      aria-label={label}
      aria-disabled={off ? "true" : undefined}
      onPress={off ? undefined : onPress}
      className={cx("rq-dashed", off && "rq-off", className)}
    >
      <span>{children}</span>
    </RacButton>
  );
  return off ? <Tooltip text={reason}>{button}</Tooltip> : button;
}

/** By how much a date moved: an arrow and words, never colour alone. */
export function Mark({ of, marks }: { of: string; marks: Marks }) {
  const mark: Schemas["QueueMark"] | undefined = marks.of.get(of);
  if (mark === undefined) return null;
  return (
    <span
      className={cx("rq-mark", mark.earlier && "rq-mark-earlier", marks.fading && "rq-mark-fading")}
    >
      <span aria-hidden="true">{mark.earlier ? "↑" : "↓"}</span> {mark.words}
    </span>
  );
}

/** A small field in a row with its Save: an item's pages, the first group's label. */
export function SmallField({
  label,
  value,
  after,
  numeric = false,
  offline,
  reason,
  className,
  onSave,
  onCancel,
}: {
  label: string;
  value: string;
  after?: string;
  numeric?: boolean;
  offline: boolean;
  reason: string;
  className?: string;
  onSave: (typed: string) => Promise<Outcome>;
  /** Escape puts it back; not given when there is nothing to go back to. */
  onCancel?: () => void;
}) {
  const [text, setText] = useState(value);
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const wrong = useId();
  const opened = onCancel !== undefined;
  useEffect(() => {
    if (opened) field.current?.select();
  }, [opened]);

  const save = async () => {
    if (saving || offline) return;
    if (text.trim() === value) {
      if (onCancel === undefined) setProblem("Type the pages first.");
      else onCancel();
      return;
    }
    setSaving(true);
    const outcome = await onSave(text);
    setSaving(false);
    if (outcome.kind === "refused") setProblem(outcome.words);
  };

  return (
    <form
      noValidate
      className={cx("rq-field", className)}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || onCancel === undefined) return;
        e.stopPropagation();
        onCancel();
      }}
    >
      <Input
        ref={field}
        aria-label={label}
        inputMode={numeric ? "numeric" : undefined}
        autoComplete="off"
        value={text}
        readOnly={offline}
        aria-disabled={offline ? "true" : undefined}
        aria-invalid={problem === undefined ? undefined : "true"}
        aria-describedby={problem === undefined ? undefined : wrong}
        className={cx(controlClass, "rq-input", offline && "rq-off")}
        onChange={(e) => {
          setText(e.target.value);
          setProblem(undefined);
        }}
      />
      {after !== undefined && <span className="rq-field-after">{after}</span>}
      <Change offline={offline} reason={reason} variant="quiet" onPress={() => void save()}>
        Save
      </Change>
      {problem !== undefined && (
        <span id={wrong} role="alert" className="rq-problem">
          {problem}
        </span>
      )}
    </form>
  );
}

/** An item's page count: words to press, a field to type it in, or a field while it is unknown. */
export function Pages({
  item,
  editing,
  offline,
  short = false,
  onEdit,
  onSave,
}: {
  item: Item;
  editing: boolean;
  offline: boolean;
  /** Without "pages unknown" before the field (the card has said so). */
  short?: boolean;
  onEdit: (editing: boolean) => void;
  onSave: (typed: string) => Promise<Outcome>;
}) {
  const unknown = item.pages === undefined;
  const reason = `You can change the pages ${backOnline}`;
  if (unknown || editing) {
    return (
      <>
        {unknown && !short && <span className="rq-unknown">pages unknown</span>}
        <SmallField
          label={`Pages of ${item.name}${item.started ? ", in all" : ""}`}
          value={item.pagesValue}
          after={item.started ? "pages in all" : "pages"}
          numeric
          offline={offline}
          reason={reason}
          onSave={onSave}
          onCancel={
            unknown
              ? undefined
              : () => {
                  onEdit(false);
                }
          }
        />
      </>
    );
  }
  return (
    <Dashed
      label={`${item.pages ?? ""} of ${item.name}, change`}
      off={offline}
      reason={reason}
      className="rq-pages"
      data-do={`pages-${item.id}`}
      onPress={() => {
        onEdit(true);
      }}
    >
      {item.pages}
    </Dashed>
  );
}

export function Waiting() {
  return (
    <span className="rq-waiting">
      <Icon name="clock" size={16} />
      Waiting to send
    </span>
  );
}
