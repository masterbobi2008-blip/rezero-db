import type { ReactNode } from "react";
import { Tooltip as RacTooltip, TooltipTrigger } from "react-aria-components/Tooltip";

/**
 * A tooltip for a control you can focus (an icon-only button): it shows on hover
 * and on keyboard focus, and Escape closes it. A chip or status icon isn't a Tab
 * stop, so it uses `HoverLabel` instead.
 */
export function Tooltip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <TooltipTrigger delay={400} closeDelay={0}>
      {children}
      <RacTooltip
        offset={6}
        className="rounded-md border border-edge bg-raised px-2 py-1 text-label text-text transition-opacity duration-(--dur-hover) data-entering:opacity-0 data-exiting:opacity-0"
      >
        {text}
      </RacTooltip>
    </TooltipTrigger>
  );
}
