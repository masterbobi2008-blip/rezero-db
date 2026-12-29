import type { ReactNode } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { lost, type Saving } from "./saving";

// What every small window of these pages is made of (phase 54; Rubric's too since phase 61): in the
// middle on a wide screen, at the bottom edge on the phone.

export interface Framed {
  phone: boolean;
  onClose: () => void;
}

export function Frame({
  title,
  phone,
  onClose,
  children,
  cross = false,
  className,
}: Framed & { title: string; children: ReactNode; cross?: boolean; className?: string }) {
  return (
    <ModalOverlay
      isOpen
      isDismissable
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      className={cx("lg-scrim", !phone && "lg-scrim-center")}
    >
      <Modal
        className={cx(
          phone ? "lg-sheet lg-sheet-short nm-win nm-win-phone" : "lg-dialog nm-win",
          className,
        )}
      >
        <Dialog className="outline-none">
          <div className="nm-win-head">
            <Heading slot="title" level={2}>
              {title}
            </Heading>
            {cross && <IconButton icon="close" label="Close" onPress={onClose} />}
          </div>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** A window's form with its buttons: Cancel, then the one it is for (on the phone that one on top). */
export function Form({
  phone,
  onClose,
  button,
  cancel: keep = "Cancel",
  danger = false,
  saving,
  offline = false,
  changed = false,
  onSubmit,
  children,
}: Framed & {
  button: string;
  /** What the other button says. */
  cancel?: string;
  /** The button takes something away for good. */
  danger?: boolean;
  saving: Pick<Saving, "busy" | "failed">;
  offline?: boolean;
  /** Changed on another device: nothing can be saved until the new version is loaded. */
  changed?: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  // A save that didn't get through makes the app count as offline; it may be tried again at once.
  const off = changed || (offline && !saving.failed);
  const main = (
    <Button
      key="main"
      type="submit"
      variant={danger ? "destructive" : "primary"}
      isPending={saving.busy}
      pendingLabel="Saving…"
      aria-disabled={off ? "true" : undefined}
    >
      {button}
    </Button>
  );
  const cancel = (
    <Button key="cancel" variant="secondary" onPress={onClose}>
      {keep}
    </Button>
  );
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!off && !saving.busy) onSubmit();
      }}
    >
      {children}
      {saving.failed && <Note>{lost}</Note>}
      <div className={cx("nm-win-buttons", off && "nm-win-off")}>
        {phone ? [main, cancel] : [cancel, main]}
      </div>
    </form>
  );
}

/** Something that has to be read before going on, with what to do about it. */
export function Note({
  children,
  action,
}: {
  children: ReactNode;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <div role="alert" className="nm-win-note">
      <Icon name="alert" size={18} />
      <span>{children}</span>
      {action !== undefined && (
        <Button variant="quiet" onPress={action.onPress}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
