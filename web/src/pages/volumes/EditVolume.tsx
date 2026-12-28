import { useState } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";
import type { VolumeView } from "../../api/client";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { Sheet } from "../log/Sheet";
import type { Outcome, VolumeField, VolumeValues } from "./actions";

export interface EditVolumeProps {
  volume: VolumeView;
  isOpen: boolean;
  phone: boolean;
  onClose: () => void;
  onSave: (start: VolumeValues, values: VolumeValues) => Promise<Outcome>;
}

/**
 * A volume's own values (the picks' "Edit"): a small form in a dialog, or a sheet on the phone.
 * The server checks them and says what is wrong with each.
 */
export function EditVolume({ volume, isOpen, phone, onClose, onSave }: EditVolumeProps) {
  const title = `Edit ${volume.name}`;
  const form = <Form volume={volume} onClose={onClose} onSave={onSave} />;
  const close = (open: boolean) => {
    if (!open) onClose();
  };
  if (phone) {
    return (
      <Sheet isOpen={isOpen} onOpenChange={close} title={title} short className="sl-sheet">
        <div className="sl-sheet-body">{form}</div>
      </Sheet>
    );
  }
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={close}
      className="lg-scrim lg-scrim-center vl-edit-scrim"
    >
      <Modal className="lg-dialog vl-dialog">
        <Dialog className="outline-none">
          <Heading slot="title" level={2} className="mb-4 font-serif text-section font-medium">
            {title}
          </Heading>
          {form}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function Form({ volume, onClose, onSave }: Pick<EditVolumeProps, "volume" | "onClose" | "onSave">) {
  // What the fields held when they were last read: a save compares with these. After another
  // device's change they are the new ones, so saving again is a choice made knowingly.
  const [changedElsewhere, setChangedElsewhere] = useState(false);
  const [start] = useState(volume.edit);
  const [values, setValues] = useState(volume.edit);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [words, setWords] = useState<string>();
  const [saving, setSaving] = useState(false);

  const set = (field: VolumeField) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setProblems((was) => Object.fromEntries(Object.entries(was).filter(([f]) => f !== field)));
  };
  const save = async () => {
    const from = changedElsewhere ? volume.edit : start;
    const fields = Object.keys(values) as VolumeField[];
    if (fields.every((f) => values[f] === from[f])) {
      onClose();
      return;
    }
    setSaving(true);
    setWords(undefined);
    const outcome = await onSave(from, values);
    setSaving(false);
    if (outcome.kind === "saved") onClose();
    if (outcome.kind === "invalid") setProblems(outcome.problems);
    if (outcome.kind === "meanwhile") {
      setChangedElsewhere(true);
      setWords(outcome.words);
    }
  };

  return (
    <form
      className="vl-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {words !== undefined && (
        <p role="alert" className="vl-form-words">
          {words} Check the values, then save again to keep yours.
        </p>
      )}
      <TextField
        label="Edition"
        value={values.edition}
        error={problems.edition}
        onChange={set("edition")}
      />
      <div className="vl-form-pair">
        <TextField
          label="Pages"
          inputMode="numeric"
          autoComplete="off"
          value={values.pages}
          error={problems.pages}
          onChange={set("pages")}
        />
        <TextField
          label="First text page"
          inputMode="numeric"
          autoComplete="off"
          value={values.firstTextPage}
          error={problems.firstTextPage}
          onChange={set("firstTextPage")}
        />
      </div>
      <TextField
        label="Notes"
        multiline
        rows={3}
        value={values.notes}
        error={problems.notes}
        onChange={set("notes")}
      />
      <div className="vl-form-foot">
        <Button variant="quiet" onPress={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" isPending={saving} pendingLabel="Saving…">
          Save
        </Button>
      </div>
    </form>
  );
}
