import type { ReactNode } from "react";
import { SwitchButton, SwitchField } from "react-aria-components/Switch";

export interface SwitchProps {
  children: ReactNode;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
  isDisabled?: boolean;
}

/**
 * An on/off switch for a setting that applies at once. The row is 44 px tall.
 * On, the track takes the primary button's deep fill and cyan edge and the knob
 * moves across (a transform), so the position, not only the colour, says "on".
 * (React Aria's newer field-and-button pair, since its single `Switch` is deprecated.)
 */
export function Switch({ children, isSelected, onChange, isDisabled }: SwitchProps) {
  return (
    <SwitchField
      isSelected={isSelected}
      onChange={onChange}
      isDisabled={isDisabled}
      className="flex flex-col data-disabled:opacity-60"
    >
      <SwitchButton className="group flex min-h-11 cursor-default items-center gap-3 text-body text-text outline-none">
        <span
          aria-hidden="true"
          className="flex h-7 w-12 shrink-0 items-center rounded-full border border-edge bg-raised px-0.5 transition-[background-color,border-color] duration-(--dur-hover) group-data-hovered:shadow-[inset_0_0_0_1px_var(--edge)] group-data-focus-visible:outline-3 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus group-data-selected:border-action-edge group-data-selected:bg-action-deep"
        >
          <span className="size-5 rounded-full bg-text-2 transition-transform duration-(--dur-hover) ease-spring group-data-selected:translate-x-5 group-data-selected:bg-on-action-deep" />
        </span>
        {children}
      </SwitchButton>
    </SwitchField>
  );
}
