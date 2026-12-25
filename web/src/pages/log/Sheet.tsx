import { useState, type ReactNode } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";
import { cx } from "../../components/cx";
import { IconButton } from "../../components/IconButton";

/**
 * A bottom sheet on the phone (the item list, Set Completed?): it slides up, its
 * grab handle can be dragged down to close it, and the scrim behind closes it too.
 * React Aria's modal does the focus, the keyboard and the hiding of the page behind.
 */
export interface SheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** Names the sheet for screen readers; shown as its heading when `heading` is set. */
  title: string;
  heading?: boolean;
  /** Sized to its content instead of nearly the full height. */
  short?: boolean;
  /** A scrim press or a swipe is not a way out (Set Completed? asks for an answer). */
  isDismissable?: boolean;
  /** Read out as a warning that waits for an answer (the form's leave question). */
  alert?: boolean;
  closeLabel?: string;
  /** Extra classes on the sheet itself (the Side content list caps its height). */
  className?: string;
  children: ReactNode;
}

export function Sheet({
  isOpen,
  onOpenChange,
  title,
  heading = true,
  short = false,
  isDismissable = true,
  alert = false,
  closeLabel = "Close",
  className,
  children,
}: SheetProps) {
  const [drag, setDrag] = useState<{ start: number; dy: number } | null>(null);

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      className="lg-scrim"
    >
      <Modal
        className={cx(short ? "lg-sheet lg-sheet-short" : "lg-sheet", className)}
        style={
          drag === null || drag.dy === 0 ? undefined : { transform: `translateY(${drag.dy}px)` }
        }
      >
        <Dialog
          role={alert ? "alertdialog" : "dialog"}
          aria-label={heading ? undefined : title}
          className="flex min-h-0 flex-1 flex-col outline-none"
        >
          <div
            className="lg-handle"
            data-testid="sheet-handle"
            onPointerDown={(e) => {
              if (!isDismissable) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag({ start: e.clientY, dy: 0 });
            }}
            onPointerMove={(e) => {
              setDrag((d) => (d === null ? d : { ...d, dy: Math.max(0, e.clientY - d.start) }));
            }}
            onPointerUp={() => {
              if (drag !== null && drag.dy > 80) onOpenChange(false);
              setDrag(null);
            }}
            onPointerCancel={() => {
              setDrag(null);
            }}
          />
          {heading && (
            <div className="flex items-center justify-between gap-3">
              <Heading slot="title" level={2} className="font-serif text-section font-medium">
                {title}
              </Heading>
              {isDismissable && (
                <IconButton
                  icon="close"
                  label={closeLabel}
                  onPress={() => {
                    onOpenChange(false);
                  }}
                />
              )}
            </div>
          )}
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
