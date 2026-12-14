import type { ReactNode } from "react";
import { CheckboxButton, CheckboxField } from "react-aria-components/Checkbox";
import { Hint } from "./Field";
import { Icon } from "./icons";

export interface CheckboxProps {
  children: ReactNode;
  /** A short help line under the label, read with it as its description. */
  hint?: string;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
  isIndeterminate?: boolean;
  isDisabled?: boolean;
}

/**
 * A tick box: the row is 44 px tall and the whole row is the target. On it takes
 * the same deep fill and cyan edge as a primary button, with a tick, so state
 * never rests on colour alone. (React Aria's newer field-and-button pair, since
 * its single `Checkbox` is deprecated.)
 */
export function Checkbox({
  children,
  hint,
  isSelected,
  onChange,
  isIndeterminate,
  isDisabled,
}: CheckboxProps) {
  return (
    <CheckboxField
      isSelected={isSelected}
      onChange={onChange}
      isIndeterminate={isIndeterminate}
      isDisabled={isDisabled}
      className="flex flex-col data-disabled:opacity-60"
    >
      <CheckboxButton className="group flex min-h-11 cursor-default items-center gap-3 py-2 text-body text-text outline-none">
        {({ isSelected: on, isIndeterminate: mixed }) => (
          <>
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-md border border-edge bg-raised text-on-action-deep transition-[scale] duration-(--dur-press) group-data-hovered:shadow-[inset_0_0_0_1px_var(--edge)] group-data-focus-visible:outline-3 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus group-data-indeterminate:border-action-edge group-data-indeterminate:bg-action-deep group-data-selected:border-action-edge group-data-selected:bg-action-deep motion-safe:group-data-pressed:scale-90"
            >
              {mixed ? (
                <Icon name="minus" size={16} />
              ) : on ? (
                <Icon name="check" size={16} />
              ) : null}
            </span>
            <span>{children}</span>
          </>
        )}
      </CheckboxButton>
      {hint !== undefined && (
        <div className="pb-1 pl-9">
          <Hint>{hint}</Hint>
        </div>
      )}
    </CheckboxField>
  );
}
