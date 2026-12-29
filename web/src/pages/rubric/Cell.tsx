import type { ReactNode, Ref } from "react";
import { Input } from "react-aria-components/Input";
import { Label } from "react-aria-components/Label";
import { TextArea } from "react-aria-components/TextArea";
import { TextField } from "react-aria-components/TextField";
import { cx } from "../../components/cx";
import { controlClass, labelClass } from "../../components/Field";
import { Icon } from "../../components/icons";

/** One field of a row. Its label shows above it, or only a screen reader hears it (`quiet`). */
export function Cell({
  ref,
  label,
  quiet = false,
  value,
  onChange,
  number = false,
  lines = false,
  most,
  invalid = false,
  describedBy,
  className,
}: {
  ref?: Ref<HTMLInputElement>;
  label: string;
  quiet?: boolean;
  value: string;
  onChange: (value: string) => void;
  /** Brings up the number keypad; the server reads the number. */
  number?: boolean;
  lines?: boolean;
  /** The most letters the server takes. */
  most: number;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}) {
  return (
    <TextField
      aria-label={quiet ? label : undefined}
      aria-describedby={describedBy}
      value={value}
      onChange={onChange}
      maxLength={most}
      isInvalid={invalid}
      validationBehavior="aria"
      className={cx("rb-cell", className)}
    >
      {!quiet && <Label className={labelClass}>{label}</Label>}
      {lines ? (
        <TextArea rows={4} className={cx(controlClass, "rb-control rb-lines")} />
      ) : (
        <Input
          ref={ref}
          inputMode={number ? "text" : undefined}
          autoComplete="off"
          className={cx(controlClass, "rb-control")}
        />
      )}
    </TextField>
  );
}

/** What is wrong with the fields above it. */
export function Problem({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="rb-problem">
      <Icon name="alert" size={16} />
      <span>{children}</span>
    </p>
  );
}
