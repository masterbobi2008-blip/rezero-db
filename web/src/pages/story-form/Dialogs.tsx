import { useState, type ReactNode } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";
import { RadioButton, RadioField, RadioGroup } from "react-aria-components/RadioGroup";
import { Button } from "../../components/Button";
import { Icon } from "../../components/icons";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Sheet } from "../log/Sheet";
import type { ConflictRow, FieldKey, Side } from "./model";

// The form's two questions (phase 36): leaving with unsaved changes, and choosing field by field
// when the story changed on the other device (pick 11B). A dialog, or a sheet on the phone.

function Ask({
  title,
  onClose,
  alert = false,
  children,
}: {
  title: string;
  onClose: () => void;
  alert?: boolean;
  children: ReactNode;
}) {
  const phone = useMediaQuery("(max-width: 700px)");
  const change = (open: boolean) => {
    if (!open) onClose();
  };
  if (phone) {
    return (
      <Sheet isOpen onOpenChange={change} title={title} alert={alert} short className="sf-sheet">
        {children}
      </Sheet>
    );
  }
  return (
    <ModalOverlay isOpen onOpenChange={change} isDismissable className="lg-scrim lg-scrim-center">
      <Modal className="lg-dialog sf-dialog">
        <Dialog role={alert ? "alertdialog" : "dialog"} className="outline-none">
          <Heading slot="title" level={2} className="sf-dialog-title">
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
  onLeave,
  onStay,
}: {
  words: string;
  onLeave: () => void;
  onStay: () => void;
}) {
  return (
    <Ask title="Leave without saving?" onClose={onStay} alert>
      <p className="sf-dialog-words">{words}</p>
      <div className="sf-dialog-buttons">
        <Button variant="destructive" onPress={onLeave}>
          Leave without saving
        </Button>
        <Button variant="secondary" autoFocus onPress={onStay}>
          Keep editing
        </Button>
      </div>
    </Ask>
  );
}

export function ConflictDialog({
  rows,
  onSave,
  onClose,
}: {
  rows: readonly ConflictRow[];
  onSave: (picks: Partial<Record<FieldKey, Side>>) => void;
  onClose: () => void;
}) {
  const [picks, setPicks] = useState<Partial<Record<FieldKey, Side>>>(() =>
    Object.fromEntries(rows.map((r) => [r.field, r.changed ? "yours" : "theirs"])),
  );
  return (
    <Ask title="This story was changed on your other device" onClose={onClose}>
      <p className="sf-dialog-words">Pick what to keep. Everything else is the same.</p>
      <div className="sf-conflicts">
        {rows.map((row) => (
          <RadioGroup
            key={row.field}
            value={picks[row.field] ?? "theirs"}
            onChange={(side) => {
              setPicks((p) => ({ ...p, [row.field]: side as Side }));
            }}
            aria-label={row.label}
            className="sf-conflict"
          >
            <span className="sf-label">{row.label}</span>
            <div className="sf-sides">
              {(["yours", "theirs"] as const).map((side) => (
                <RadioField key={side} value={side}>
                  <RadioButton className="sf-side">
                    {({ isSelected }) => (
                      <>
                        <span className="sf-side-head">
                          {side === "yours" ? "Yours" : "Other device"}
                          {isSelected && <Icon name="check" />}
                        </span>
                        <span className="sf-side-words">
                          {row[side] === "" ? "Empty" : row[side]}
                        </span>
                      </>
                    )}
                  </RadioButton>
                </RadioField>
              ))}
            </div>
          </RadioGroup>
        ))}
      </div>
      <div className="sf-dialog-buttons">
        <Button
          variant="primary"
          autoFocus
          onPress={() => {
            onSave(picks);
          }}
        >
          Save these
        </Button>
        <Button variant="quiet" onPress={onClose}>
          Go back
        </Button>
      </div>
    </Ask>
  );
}
