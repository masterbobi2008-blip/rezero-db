import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Select } from "../../components/Select";
import { kinds, pageText, type Kind, type Row } from "./model";

/**
 * A part's kind, number, name and title (picks 3B): a raised strip in the row on the laptop, a
 * sheet on the phone. An empty Title field says nothing about a title that may not show yet; left
 * empty, it isn't sent and the server keeps what it has.
 */
export function NameForm({
  row,
  strip,
  onDone,
  onCancel,
}: {
  row: Row;
  strip: boolean;
  onDone: (row: Row) => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<Kind>(row.kind);
  const [number, setNumber] = useState(row.number ?? "");
  const [label, setLabel] = useState(row.label ?? "");
  const [title, setTitle] = useState(row.title ?? "");
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => {
    form.current?.querySelector("button")?.focus({ preventScroll: true });
  }, []);

  /** What was typed; a field left as it was says what it said before, or nothing. */
  const kept = (typed: string, before: string | undefined) =>
    typed === (before ?? "") ? before : typed;

  return (
    <form
      ref={form}
      className={cx("ch-form", strip && "ch-form-strip")}
      data-kind={kind}
      onSubmit={(e) => {
        e.preventDefault();
        onDone({
          ...row,
          kind,
          number: kept(number, row.number),
          label: kept(label, row.label),
          title: kept(title, row.title),
        });
      }}
      onKeyDown={(e) => {
        if (!strip || e.key !== "Escape") return;
        e.stopPropagation();
        onCancel();
      }}
    >
      <div className="ch-form-kind">
        <Select
          label="Kind"
          options={kinds}
          value={kind}
          onChange={(next) => {
            setKind(next as Kind);
          }}
        />
      </div>
      {kind === "chapter" && (
        <div className="ch-form-number">
          <label htmlFor={`${id}-number`}>Number</label>
          <input
            id={`${id}-number`}
            className="ch-field"
            inputMode="numeric"
            autoComplete="off"
            value={number}
            onChange={(e) => {
              setNumber(pageText(e.target.value));
            }}
          />
        </div>
      )}
      {kind === "other" && (
        <div>
          <label htmlFor={`${id}-label`}>Name</label>
          <input
            id={`${id}-label`}
            className="ch-field"
            autoComplete="off"
            maxLength={200}
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
            }}
          />
        </div>
      )}
      <div>
        <label htmlFor={`${id}-title`}>Title</label>
        <input
          id={`${id}-title`}
          className="ch-field"
          autoComplete="off"
          maxLength={300}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
        />
      </div>
      <div className="ch-form-done">
        <Button type="submit" variant="secondary" fullWidth={!strip}>
          Done
        </Button>
      </div>
    </form>
  );
}
