import type { ReactNode } from "react";
import {
  ToggleButton as RacToggleButton,
  type ToggleButtonProps as RacToggleButtonProps,
} from "react-aria-components/ToggleButton";
import { cx } from "./cx";

/**
 * A button that stays pressed (Show / Hide, a switch of a view): an outline
 * button whose pressed state thickens its outline. It tells a screen reader
 * `aria-pressed`, so the label should stay the same or say the action.
 */
export interface ToggleButtonProps extends Omit<
  RacToggleButtonProps,
  "className" | "style" | "children"
> {
  children: ReactNode;
}

export function ToggleButton({ children, ...rest }: ToggleButtonProps) {
  return (
    <RacToggleButton
      {...rest}
      className={cx(
        "inline-flex min-h-11 min-w-16 select-none items-center justify-center gap-2 rounded-xl border border-edge bg-transparent px-3 text-body font-medium text-text",
        "transition-[translate,scale,box-shadow] duration-(--dur-hover) ease-spring",
        "motion-safe:data-hovered:-translate-y-0.5 motion-safe:data-pressed:scale-[0.97]",
        "data-hovered:shadow-[inset_0_0_0_1px_var(--edge)] data-selected:border-text data-selected:shadow-[inset_0_0_0_1px_var(--text)]",
        "data-disabled:cursor-not-allowed data-disabled:opacity-60",
      )}
    >
      {children}
    </RacToggleButton>
  );
}
