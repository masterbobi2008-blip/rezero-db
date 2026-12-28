import type { ReactNode } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import type { Difference } from "./model";

// The editor's two questions: leaving with something typed, and what to keep when the pages were
// changed on the other device. On the phone they stand at the bottom edge with full-width buttons.

function Ask({
  title,
  phone,
  alert = false,
  onClose,
  children,
}: {
  title: string;
  phone: boolean;
  alert?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <ModalOverlay
      isOpen
      isDismissable
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      className={cx("lg-scrim", !phone && "lg-scrim-center")}
    >
      <Modal className={phone ? "lg-sheet lg-sheet-short ch-ask ch-ask-phone" : "lg-dialog ch-ask"}>
        <Dialog role={alert ? "alertdialog" : "dialog"} className="outline-none">
          <Heading slot="title" level={2} className="ch-ask-title">
            {title}
          </Heading>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

export function LeaveDialog({
  words,
  phone,
  onLeave,
  onStay,
}: {
  words: string;
  phone: boolean;
  onLeave: () => void;
  onStay: () => void;
}) {
  return (
    <Ask title="Leave without saving?" phone={phone} alert onClose={onStay}>
      <p className="ch-ask-words">{words}</p>
      <div className="ch-ask-buttons">
        <Button variant="secondary" autoFocus onPress={onStay}>
          Keep editing
        </Button>
        <Button variant="destructive" onPress={onLeave}>
          Leave without saving
        </Button>
      </div>
    </Ask>
  );
}

export function DiffersDialog({
  rows,
  phone,
  onKeepMine,
  onTakeTheirs,
  onClose,
}: {
  rows: readonly Difference[];
  phone: boolean;
  onKeepMine: () => void;
  onTakeTheirs: () => void;
  onClose: () => void;
}) {
  return (
    <Ask title="These pages were changed on your other device" phone={phone} onClose={onClose}>
      <p className="ch-ask-words">Pick what to keep. Everything else is the same.</p>
      <table className="ch-differs">
        <thead>
          <tr>
            <th scope="col">Part</th>
            <th scope="col">Yours</th>
            <th scope="col">Other device</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <th scope="row">{row.part}</th>
              <td>{row.yours}</td>
              <td>{row.other}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ch-ask-buttons">
        <Button variant="secondary" autoFocus onPress={onKeepMine}>
          Keep mine
        </Button>
        <Button variant="secondary" onPress={onTakeTheirs}>
          Take the other device’s
        </Button>
      </div>
    </Ask>
  );
}
