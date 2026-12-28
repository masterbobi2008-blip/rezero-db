import type { ComponentProps, ReactNode } from "react";
import { Input } from "react-aria-components/Input";
import { Label } from "react-aria-components/Label";
import { TextArea } from "react-aria-components/TextArea";
import { TextField as RacTextField } from "react-aria-components/TextField";
import { cx } from "./cx";
import { controlClass, ErrorMessage, Hint, labelClass } from "./Field";

export interface TextFieldProps {
  label: string;
  /** A short help line under the label. */
  hint?: string;
  /** What is wrong and what to do; its presence marks the field invalid. */
  error?: string;
  value: string;
  onChange: (value: string) => void;
  name?: string;
  type?: "text" | "password" | "email" | "tel" | "url";
  /** For a number: "numeric" or "decimal" brings up the number keypad. No maths happens here: Go checks the value. */
  inputMode?: "text" | "numeric" | "decimal" | "email" | "tel" | "url";
  autoComplete?: string;
  autoCapitalize?: ComponentProps<"input">["autoCapitalize"];
  autoCorrect?: ComponentProps<"input">["autoCorrect"];
  spellCheck?: boolean;
  placeholder?: string;
  isDisabled?: boolean;
  isRequired?: boolean;
  /** A window's first field takes the cursor when the window opens. */
  autoFocus?: boolean;
  /** A text area instead of one line. */
  multiline?: boolean;
  rows?: number;
  /** Something beside the control (a Show / Hide toggle). */
  trailing?: ReactNode;
}

/** A labelled text field with an optional hint and error. One line, or several with `multiline`. */
export function TextField({
  label,
  hint,
  error,
  value,
  onChange,
  name,
  type,
  inputMode,
  autoComplete,
  autoCapitalize,
  autoCorrect,
  spellCheck,
  placeholder,
  isDisabled,
  isRequired,
  autoFocus,
  multiline = false,
  rows = 4,
  trailing,
}: TextFieldProps) {
  const control = {
    className: cx(
      controlClass,
      multiline && "min-h-24 resize-y py-2",
      trailing !== undefined && "min-w-0 flex-1",
    ),
    autoCapitalize,
    autoCorrect,
    spellCheck,
    placeholder,
  };
  return (
    <RacTextField
      value={value}
      onChange={onChange}
      name={name}
      type={type}
      inputMode={inputMode}
      autoComplete={autoComplete}
      isDisabled={isDisabled}
      isRequired={isRequired}
      autoFocus={autoFocus}
      isInvalid={error !== undefined}
      validationBehavior="aria"
      className="flex flex-col gap-1"
    >
      <Label className={labelClass}>{label}</Label>
      {hint !== undefined && <Hint>{hint}</Hint>}
      <div className="flex gap-2">
        {multiline ? <TextArea {...control} rows={rows} /> : <Input {...control} />}
        {trailing}
      </div>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
    </RacTextField>
  );
}
