import { Button } from "react-aria-components/Button";
import { Label } from "react-aria-components/Label";
import { ListBox, ListBoxItem } from "react-aria-components/ListBox";
import { Popover } from "react-aria-components/Popover";
import { Select as RacSelect, SelectValue } from "react-aria-components/Select";
import { controlClass, ErrorMessage, Hint, labelClass } from "./Field";
import { cx } from "./cx";
import { Icon } from "./icons";

export interface SelectOption {
  /** What the program keeps and sends. */
  id: string;
  /** What the person reads. */
  label: string;
}

export interface SelectProps {
  label: string;
  hint?: string;
  error?: string;
  options: readonly SelectOption[];
  /** The chosen option's id; null for none yet. */
  value: string | null;
  onChange: (id: string) => void;
  placeholder?: string;
  isDisabled?: boolean;
}

/**
 * A drop-down list: a button that opens RAC's popover with a list you can move
 * through with the arrow keys, type to jump in, and close with Escape.
 */
export function Select({
  label,
  hint,
  error,
  options,
  value,
  onChange,
  placeholder = "Choose…",
  isDisabled,
}: SelectProps) {
  return (
    <RacSelect
      value={value}
      onChange={(key) => {
        if (typeof key === "string") onChange(key);
      }}
      placeholder={placeholder}
      isDisabled={isDisabled}
      isInvalid={error !== undefined}
      validationBehavior="aria"
      className="flex flex-col gap-1"
    >
      <Label className={labelClass}>{label}</Label>
      {hint !== undefined && <Hint>{hint}</Hint>}
      <Button
        className={cx(
          controlClass,
          "flex items-center justify-between gap-2 text-left data-pressed:shadow-[inset_0_0_0_1px_var(--edge)]",
        )}
      >
        <SelectValue className="min-w-0 truncate data-placeholder:text-muted" />
        <Icon name="chevron-down" className="shrink-0 text-muted" />
      </Button>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
      <Popover
        offset={6}
        className="min-w-(--trigger-width) overflow-auto rounded-xl border border-edge bg-raised p-1 transition-opacity duration-(--dur-hover) data-entering:opacity-0 data-exiting:opacity-0"
      >
        <ListBox className="outline-none">
          {options.map((option) => (
            <ListBoxItem
              key={option.id}
              id={option.id}
              textValue={option.label}
              className="flex min-h-11 cursor-default items-center justify-between gap-3 rounded-lg px-3 text-body text-text outline-none data-focused:bg-ground data-selected:font-medium data-focus-visible:outline-3 data-focus-visible:-outline-offset-3 data-focus-visible:outline-focus"
            >
              {({ isSelected }) => (
                <>
                  <span className="truncate">{option.label}</span>
                  {isSelected && <Icon name="check" className="shrink-0" />}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </RacSelect>
  );
}
