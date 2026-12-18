import { Button } from "react-aria-components/Button";
import { Input } from "react-aria-components/Input";
import { Label } from "react-aria-components/Label";
import { SearchField as RacSearchField } from "react-aria-components/SearchField";
import { cx } from "./cx";
import { controlClass, ErrorMessage, Hint, labelClass } from "./Field";
import { Icon } from "./icons";

export interface SearchFieldProps {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  /** Enter was pressed. */
  onSubmit?: (value: string) => void;
  placeholder?: string;
  isDisabled?: boolean;
  /** The label stays for screen readers only (a search box whose placeholder says what it is). */
  hideLabel?: boolean;
  autoFocus?: boolean;
}

/**
 * A search box: a magnifier, a clear button that shows only when there is text,
 * and Escape clears too. The browser's own clear mark is hidden so there is one.
 */
export function SearchField({
  label,
  hint,
  error,
  value,
  onChange,
  onSubmit,
  placeholder,
  isDisabled,
  hideLabel = false,
  autoFocus,
}: SearchFieldProps) {
  return (
    <RacSearchField
      value={value}
      onChange={onChange}
      onSubmit={onSubmit}
      isDisabled={isDisabled}
      autoFocus={autoFocus}
      isInvalid={error !== undefined}
      validationBehavior="aria"
      className="group flex flex-col gap-1"
    >
      <Label className={cx(labelClass, hideLabel && "sr-only")}>{label}</Label>
      {hint !== undefined && <Hint>{hint}</Hint>}
      <div className="relative">
        <Icon
          name="search"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <Input
          placeholder={placeholder}
          className={cx(
            controlClass,
            "pr-11 pl-10 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden",
          )}
        />
        <Button className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-xl text-muted outline-none group-data-empty:hidden data-hovered:text-text data-focus-visible:outline-3 data-focus-visible:outline-offset-[-3px] data-focus-visible:outline-focus">
          <Icon name="close" />
        </Button>
      </div>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
    </RacSearchField>
  );
}
