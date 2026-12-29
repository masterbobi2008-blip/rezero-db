import { useBlocker } from "@tanstack/react-router";
import { useState } from "react";
import { deleteRubric, makeRubricCurrent, renameRubric, type RubricResult } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { TextField } from "../../components/TextField";
import { Form, Frame, Note, type Framed } from "../names/Frame";
import { useSaving, type Saving } from "../names/saving";

// The windows of a version (phase 61, picks 14B and the quick round): its name, making it Current
// and deleting a Draft. Each carries the stamp of the version as the window shows it.

export type Asked = { kind: "rename" | "current" | "delete"; code: string };

type Saved = Schemas["RubricSaved"];
type Card = Schemas["RubricVersionCard"];
type Refused = Extract<RubricResult, { kind: "refused" }>;

interface Common extends Framed {
  card: Card;
  /** The code of the version that is Current. */
  now: string;
  offline: boolean;
  onSaved: (saved: Saved) => Promise<void>;
  /** Asks again; the window then shows the version as it is now. */
  onRefresh: () => Promise<unknown>;
}

/** Which window is asked for. Back closes it first; it isn't in the address. */
export function useAsked() {
  const state = useState<Asked>();
  const [asked, setAsked] = state;
  useBlocker({
    shouldBlockFn: ({ action }) => {
      if (asked === undefined || action !== "BACK") return false;
      setAsked(undefined);
      return true;
    },
    enableBeforeUnload: false,
  });
  return state;
}

export function VersionWindow({ asked, ...common }: Common & { asked: Asked }) {
  if (asked.kind === "rename") return <Rename {...common} />;
  if (asked.kind === "current") return <MakeCurrent {...common} />;
  return <Delete {...common} />;
}

/** Changed on another device: what to do about it. */
function Refusal({
  saving,
  onRefresh,
}: {
  saving: Saving<Saved, Refused>;
  onRefresh: () => Promise<unknown>;
}) {
  if (saving.refused === undefined) return null;
  return (
    <Note
      action={{
        label: "Show it as it is now",
        onPress: () => {
          void onRefresh().then((now) => {
            if (now !== undefined) saving.say();
          });
        },
      }}
    >
      {saving.refused.words}
    </Note>
  );
}

function Rename({ card, phone, offline, onClose, onSaved, onRefresh }: Common) {
  const [name, setName] = useState(card.name);
  const saving = useSaving<Saved, Refused>();
  return (
    <Frame title={`Rename ${card.code}`} phone={phone} onClose={onClose}>
      <Form
        phone={phone}
        onClose={onClose}
        button="Save name"
        saving={saving}
        offline={offline}
        changed={saving.refused !== undefined}
        onSubmit={() => {
          void saving
            .send({ stamp: card.stamp, name }, (body) => renameRubric(card.code, body))
            .then((saved) => (saved === undefined ? undefined : onSaved(saved)));
        }}
      >
        <TextField
          label="Name"
          value={name}
          onChange={setName}
          autoFocus={!phone}
          autoComplete="off"
          error={saving.problems.name}
        />
        <Refusal saving={saving} onRefresh={onRefresh} />
      </Form>
    </Frame>
  );
}

function MakeCurrent({ card, now, phone, offline, onClose, onSaved, onRefresh }: Common) {
  const saving = useSaving<Saved, Refused>();
  return (
    <Frame
      title={`Make ${card.code} Current?`}
      phone={phone}
      onClose={onClose}
      cross
      className="rb-window-wide"
    >
      <Form
        phone={phone}
        onClose={onClose}
        button={`Make ${card.code} Current`}
        cancel={`Keep ${now}`}
        saving={saving}
        offline={offline}
        changed={saving.refused !== undefined}
        onSubmit={() => {
          void saving
            .send({ stamp: card.stamp, now, undo: false, undated: false, draft: false }, (body) =>
              makeRubricCurrent(card.code, body),
            )
            .then((saved) => (saved === undefined ? undefined : onSaved(saved)));
        }}
      >
        <table className="rb-compare">
          <thead>
            <tr>
              <td />
              <th scope="col">Now, {now}</th>
              <th scope="col">After, {card.code}</th>
            </tr>
          </thead>
          <tbody>
            {card.compare.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td>{row.now}</td>
                <td>{row.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="rb-window-words">
          Rankings, Stats and every list will use {card.code}. No rating is lost, and you can make{" "}
          {now} Current again at any time.
        </p>
        <Refusal saving={saving} onRefresh={onRefresh} />
      </Form>
    </Frame>
  );
}

function Delete({ card, phone, offline, onClose, onSaved, onRefresh }: Common) {
  const saving = useSaving<Saved, Refused>();
  return (
    <Frame title={card.deleteTitle} phone={phone} onClose={onClose}>
      <Form
        phone={phone}
        onClose={onClose}
        button="Delete Draft"
        cancel={`Keep ${card.code}`}
        danger
        saving={saving}
        offline={offline}
        changed={saving.refused !== undefined}
        onSubmit={() => {
          void saving
            .send({ stamp: card.stamp }, (query) => deleteRubric(card.code, query))
            .then((saved) => (saved === undefined ? undefined : onSaved(saved)));
        }}
      >
        <p className="rb-window-words">
          This can’t be undone. Your other versions stay as they are.
        </p>
        <Refusal saving={saving} onRefresh={onRefresh} />
      </Form>
    </Frame>
  );
}
