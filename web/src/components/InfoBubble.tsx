import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";
import { OverlayArrow, Popover } from "react-aria-components/Popover";
import "./info-icon.css";

/**
 * A circled i that answers in a small bubble: what a page's main number is made of (phase 66,
 * `InfoIcon`), or what a setting does (phase 68). Everything in it is there before it opens, so it
 * opens at once, offline too.
 */
export function InfoBubble({
  label,
  name,
  className,
  children,
}: {
  /** What the icon is called: "What Text size does". */
  label: string;
  /** What the bubble is called, and its first line. */
  name: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <DialogTrigger>
      <Button aria-label={label} className={["if-icon", className].join(" ").trim()}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
      </Button>
      <Popover placement="bottom" offset={12} containerPadding={20} className="if-bubble">
        <OverlayArrow className="if-tip">
          <i aria-hidden="true" />
        </OverlayArrow>
        <Dialog aria-label={name} className="if-words">
          <p className="if-name">{name}</p>
          {children}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
