import type { ReactNode } from "react";

/**
 * A small label drawn in CSS above something that isn't a Tab stop (a score
 * chip, a status icon). The thing itself carries the screen-reader name, so the
 * label is hidden from them; it only shows on a laptop's pointer hover. A phone
 * and a screen reader get the same words from the name.
 */
export function HoverLabel({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="group/hint relative inline-flex">
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-md border border-edge bg-raised px-2 py-1 text-label whitespace-nowrap text-text opacity-0 transition-opacity delay-300 duration-(--dur-hover) group-hover/hint:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}
