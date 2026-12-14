import type { ReactNode } from "react";
import {
  ToggleButton as RacToggleButton,
  type ToggleButtonProps as RacToggleButtonProps,
} from "react-aria-components/ToggleButton";
import { cx } from "./cx";
import { Icon } from "./icons";

/**
 * A filter you can switch on and off (a status, a camp, a tag). A pill, 44 px
 * tall. Selected is an outline, a tick and a heavier edge, never a bright fill:
 * filled shapes are scores. The tick's place is always kept, so the chip does
 * not change width when it is chosen.
 */
export interface FilterChipProps extends Omit<
  RacToggleButtonProps,
  "className" | "style" | "children"
> {
  children: ReactNode;
}

export function FilterChip({ children, ...rest }: FilterChipProps) {
  return (
    <RacToggleButton
      {...rest}
      className={cx(
        "group inline-flex min-h-11 select-none items-center gap-1.5 rounded-full border border-edge bg-transparent pr-4 pl-3 text-body text-text",
        "transition-[translate,scale,box-shadow] duration-(--dur-hover) ease-spring",
        "motion-safe:data-hovered:-translate-y-0.5 motion-safe:data-pressed:scale-[0.97]",
        "data-hovered:shadow-[inset_0_0_0_1px_var(--edge)] data-selected:border-text data-selected:font-medium data-selected:shadow-[inset_0_0_0_1px_var(--text)]",
        "data-disabled:cursor-not-allowed data-disabled:opacity-60",
      )}
    >
      <Icon
        name="check"
        size={16}
        className="opacity-0 transition-opacity duration-(--dur-press) group-data-selected:opacity-100"
      />
      {children}
    </RacToggleButton>
  );
}
