import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";
import {
  addName,
  hideName,
  mergeName,
  previewMerge,
  renameName,
  setOtherNames,
  type NamesView,
} from "../../api/calls";
import { type Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { Select } from "../../components/Select";
import { Loading, Skeleton } from "../../components/Skeleton";
import { SuggestField } from "../../components/SuggestField";
import { TextField } from "../../components/TextField";
import { exactly, type Card } from "./find";
import { lost, useSaving, type Saving } from "./saving";
import type { NamesWords } from "./words";

// The windows of a page of names (phase 54, picks 12A, 13A and the quick round): rename, other
// names, the merge, add and "Hidden by you". In the middle on a wide screen, at the bottom edge on
// the phone, where the keyboard waits for a press on a field. Every save carries the stamp of the
// name as the window read it.

export type Window =
  | { kind: "rename" | "others" | "who"; id: string }
  | { kind: "merge"; from: string; into: string }
  | { kind: "add" }
  | { kind: "hidden" };

type Saved = Schemas["NameSaved"];

interface Frame {
  phone: boolean;
  onClose: () => void;
}

interface Common extends Frame {
  words: NamesWords;
  view: NamesView;
  offline: boolean;
  /** A save went through: the page asks again, says so and opens `open` where one is given. */
  onSaved: (saved: Saved, open?: string) => Promise<void>;
  /** Asks again; the answer, or nothing when it didn't come. */
  onRefresh: () => Promise<NamesView | undefined>;
  onWindow: (next: Window) => void;
}

function Frame({
  title,
  phone,
  onClose,
  children,
  cross = false,
}: Frame & { title: string; children: ReactNode; cross?: boolean }) {
  return (
    <ModalOverlay
      isOpen
      isDismissable
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      className={cx("lg-scrim", !phone && "lg-scrim-center")}
    >
      <Modal className={phone ? "lg-sheet lg-sheet-short nm-win nm-win-phone" : "lg-dialog nm-win"}>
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
function Form({
  phone,
  onClose,
  button,
  saving,
  offline = false,
  changed = false,
  onSubmit,
  children,
}: Frame & {
  button: string;
  saving: Saving;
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
      variant="primary"
      isPending={saving.busy}
      pendingLabel="Saving…"
      aria-disabled={off ? "true" : undefined}
    >
      {button}
    </Button>
  );
  const cancel = (
    <Button key="cancel" variant="secondary" onPress={onClose}>
      Cancel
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
function Note({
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

/** The note after a refused save: changed elsewhere, or a name he hid himself. */
function Refusal({
  saving,
  onLoad,
  onShow,
}: {
  saving: Saving;
  onLoad: () => void;
  onShow: (other: Schemas["NameTaker"]) => void;
}) {
  const { refused } = saving;
  if (refused === undefined || refused.reason === "taken") return null;
  const { other } = refused;
  if (refused.reason === "hidden") {
    return (
      <Note
        action={
          other === undefined
            ? undefined
            : {
                label: "Show again",
                onPress: () => {
                  onShow(other);
                },
              }
        }
      >
        {refused.words}
      </Note>
    );
  }
  return <Note action={{ label: "Load the new version", onPress: onLoad }}>{refused.words}</Note>;
}

export function Windows({ window, ...common }: Common & { window: Window }) {
  const { view, words, onClose } = common;
  const card = "id" in window ? view.names.find((c) => c.id === window.id) : undefined;
  switch (window.kind) {
    case "add":
      return <Add {...common} />;
    case "hidden":
      return <HiddenByYou {...common} />;
    case "merge":
      return <Merge key={`${window.from} ${window.into}`} {...common} {...window} />;
    case "rename":
      return card === undefined ? null : <Rename {...common} card={card} />;
    case "others":
      return card === undefined ? null : <Others {...common} card={card} />;
    case "who":
      return card === undefined ? null : (
        <Frame title={words.mergeTitle(card.name)} phone={common.phone} onClose={onClose}>
          <Who {...common} card={card} />
        </Frame>
      );
  }
}

/** Shows one again that he hid: from its row, and from a form that met its name. */
const showAgain = (other: { id: string; stamp: string }) => ({
  body: { stamp: other.stamp, hidden: false },
  save: (body: Schemas["NameHide"]) => hideName(other.id, body),
});

function Rename(props: Common & { card: Card }) {
  const { card, phone, onClose, offline, onSaved, onRefresh } = props;
  const [base, setBase] = useState(card);
  const [name, setName] = useState(card.name);
  const [said, setSaid] = useState("");
  const saving = useSaving();
  const { refused } = saving;
  const changed = refused?.reason === "changed";
  const save = async () => {
    const saved = await saving.send({ stamp: base.stamp, name }, (body) =>
      renameName(base.id, body),
    );
    if (saved !== undefined) await onSaved(saved);
  };
  // A name that is taken leads to the merge of the two.
  if (refused?.reason === "taken" && refused.other !== undefined) {
    return <Merge {...props} from={base.id} into={refused.other.id} />;
  }
  return (
    <Frame title={`Rename ${base.name}`} phone={phone} onClose={onClose}>
      <Form
        phone={phone}
        onClose={onClose}
        button="Save name"
        saving={saving}
        offline={offline}
        changed={changed}
        onSubmit={() => void save()}
      >
        <TextField
          label="Name"
          value={name}
          onChange={setName}
          error={saving.problems.name}
          autoComplete="off"
          autoFocus={!phone}
        />
        <Refusal
          saving={saving}
          onLoad={() => {
            void onRefresh().then((view) => {
              const now = view?.names.find((c) => c.id === base.id);
              if (view === undefined) return;
              if (now === undefined) {
                onClose();
                return;
              }
              setBase(now);
              setName(now.name);
              saving.say();
            });
          }}
          onShow={(other) => {
            const { body, save: show } = showAgain(other);
            void saving.send(body, show).then(async (saved) => {
              if (saved === undefined) return;
              await onRefresh();
              setSaid(saved.message);
            });
          }}
        />
        <p role="status" className="nm-win-said">
          {said}
        </p>
      </Form>
    </Frame>
  );
}

function Others({ card, phone, onClose, offline, onSaved, onRefresh }: Common & { card: Card }) {
  const [base, setBase] = useState(card);
  const [also, setAlso] = useState(card.also.join(", "));
  const saving = useSaving();
  const changed = saving.refused?.reason === "changed";
  const save = async () => {
    const saved = await saving.send({ stamp: base.stamp, also }, (body) =>
      setOtherNames(base.id, body),
    );
    if (saved !== undefined) await onSaved(saved);
  };
  return (
    <Frame title={`Other names for ${base.name}`} phone={phone} onClose={onClose}>
      <Form
        phone={phone}
        onClose={onClose}
        button="Save names"
        saving={saving}
        offline={offline}
        changed={changed}
        onSubmit={() => void save()}
      >
        <TextField
          label="Other names"
          hint="Separate them with commas. Search finds them too."
          value={also}
          onChange={setAlso}
          error={saving.problems.also}
          autoComplete="off"
          autoFocus={!phone}
        />
        <Refusal
          saving={saving}
          onLoad={() => {
            void onRefresh().then((view) => {
              const now = view?.names.find((c) => c.id === base.id);
              if (view === undefined) return;
              if (now === undefined) {
                onClose();
                return;
              }
              setBase(now);
              setAlso(now.also.join(", "));
              saving.say();
            });
          }}
          onShow={() => undefined}
        />
      </Form>
    </Frame>
  );
}

function Who({ card, phone, onClose, words, view, onWindow }: Common & { card: Card }) {
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<Card>();
  const [error, setError] = useState<string>();
  const saving = useSaving();
  const others = view.names.filter((c) => c.id !== card.id);
  const missing = (name: string) => `There is no ${name.trim()} on this page. Check the name.`;
  const go = () => {
    const into = picked ?? exactly(others, typed);
    if (into !== undefined && typed.trim() !== "") {
      onWindow({ kind: "merge", from: card.id, into: into.id });
    } else if (picked !== undefined) {
      onWindow({ kind: "merge", from: card.id, into: picked.id });
    } else {
      setError(typed.trim() === "" ? "Type a name first." : missing(typed));
    }
  };
  return (
    <Form phone={phone} onClose={onClose} button="Show the merge" saving={saving} onSubmit={go}>
      <SuggestField
        label={words.who}
        options={others.map((c) => ({ id: c.id, label: c.name, also: c.also }))}
        autoFocus={!phone}
        onText={(text) => {
          setTyped(text);
          setError(undefined);
          if (text.trim() !== "") setPicked(undefined);
        }}
        onPick={(id) => {
          setPicked(others.find((c) => c.id === id));
        }}
        emptyText={missing(typed)}
      />
      {picked !== undefined && (
        <p className="nm-win-picked">
          <Icon name="check" size={18} />
          {picked.name}
        </p>
      )}
      <p className="nm-win-hint">You see what happens before anything changes.</p>
      {error !== undefined && <Note>{error}</Note>}
    </Form>
  );
}

function Merge({
  from,
  into,
  phone,
  onClose,
  offline,
  onSaved,
}: Common & { from: string; into: string }) {
  const saving = useSaving();
  const [done, setDone] = useState(false);
  const query = useQuery({
    // Not one of the views: a save asks for those again, and one of these two is gone by then.
    queryKey: ["name-merge", from, into],
    queryFn: () => previewMerge(from, into),
    staleTime: Infinity,
    gcTime: 0,
    // Once they are one, there is nothing to ask about any more.
    enabled: !done,
  });
  const merge = query.data;
  const changed = saving.refused !== undefined;
  const save = async () => {
    if (merge === undefined) return;
    const saved = await saving.send(
      { stamp: merge.from.stamp, into: merge.into.id, intoStamp: merge.into.stamp },
      (body) => mergeName(merge.from.id, body),
    );
    if (saved === undefined) return;
    setDone(true);
    await onSaved(saved, saved.id);
  };
  return (
    <Frame title="Merge the two?" phone={phone} onClose={onClose}>
      {merge === undefined ? (
        query.isError ? (
          <>
            <Note
              action={{
                label: "Try again",
                onPress: () => void query.refetch(),
              }}
            >
              Couldn’t show the merge. Check your connection and try again.
            </Note>
            <div className="nm-win-buttons">
              <Button variant="secondary" onPress={onClose}>
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <Loading>
            <Skeleton className="nm-win-waiting" />
          </Loading>
        )
      ) : (
        <Form
          phone={phone}
          onClose={onClose}
          button={merge.button}
          saving={saving}
          offline={offline}
          changed={changed}
          onSubmit={() => void save()}
        >
          <div className="nm-merge">
            <div className="nm-merge-two">
              <Plate name={merge.from.name} words={merge.from.words} />
              <Icon name="plus" label="and" />
              <Plate name={merge.into.name} words={merge.into.words} />
            </div>
            <Icon name="arrow-down" label="become" />
            <Plate name={merge.name} words={merge.words} also={merge.also} result />
          </div>
          <p className="nm-win-warning">This can’t be undone.</p>
          {Object.values(saving.problems).map((problem) => (
            <Note key={problem}>{problem}</Note>
          ))}
          <Refusal
            saving={saving}
            onLoad={() => {
              void query.refetch().then((answer) => {
                if (answer.data !== undefined && !answer.isError) saving.say();
              });
            }}
            onShow={() => undefined}
          />
        </Form>
      )}
    </Frame>
  );
}

function Plate({
  name,
  words,
  also = [],
  result = false,
}: {
  name: string;
  words: string;
  also?: readonly string[];
  result?: boolean;
}) {
  return (
    <div className={cx("nm-merge-plate", result && "nm-merge-result")}>
      <b>{name}</b>
      <span>{words}</span>
      {also.length > 0 && <span>also {also.join(", ")}</span>}
    </div>
  );
}

function Add({ words, view, phone, onClose, offline, onSaved }: Common) {
  const [name, setName] = useState("");
  const [also, setAlso] = useState("");
  const [first, setFirst] = useState(view.first);
  const saving = useSaving();
  const { refused } = saving;
  const save = async () => {
    const saved = await saving.send({ kind: words.kind, name, also, first }, addName);
    if (saved !== undefined) await onSaved(saved, saved.id);
  };
  return (
    <Frame title={words.addTitle} phone={phone} onClose={onClose}>
      <Form
        phone={phone}
        onClose={onClose}
        button={words.add}
        saving={saving}
        offline={offline}
        onSubmit={() => void save()}
      >
        <TextField
          label="Name"
          value={name}
          onChange={setName}
          error={saving.problems.name ?? (refused?.reason === "taken" ? refused.words : undefined)}
          autoComplete="off"
          autoFocus={!phone}
        />
        <TextField
          label="Other names"
          hint="Separate them with commas. You can leave this empty."
          value={also}
          onChange={setAlso}
          error={saving.problems.also}
          autoComplete="off"
        />
        <Select
          label={words.first}
          options={view.firsts.map((f) => ({ id: f.value, label: f.label }))}
          value={first}
          onChange={setFirst}
          error={saving.problems.first}
        />
        <Refusal
          saving={saving}
          onLoad={onClose}
          onShow={(other) => {
            const { body, save: show } = showAgain(other);
            void saving.send(body, show).then(async (saved) => {
              if (saved !== undefined) await onSaved(saved, saved.id);
            });
          }}
        />
      </Form>
    </Frame>
  );
}

function HiddenByYou({ words, view, phone, onClose, offline, onRefresh }: Common) {
  const saving = useSaving();
  const [said, setSaid] = useState("");
  const show = async (hidden: Schemas["NameHidden"]) => {
    setSaid("");
    const { body, save } = showAgain(hidden);
    const saved = await saving.send(body, save);
    if (saved === undefined) return;
    await onRefresh();
    setSaid(saved.message);
  };
  return (
    <Frame title="Hidden by you" phone={phone} onClose={onClose} cross>
      {view.hidden.length === 0 ? (
        <p className="nm-win-hint">{words.noneHidden}</p>
      ) : (
        <ul className="nm-hidden">
          {view.hidden.map((hidden) => (
            <li key={hidden.id}>
              <span>
                <b>{hidden.name}</b>
                <small>{hidden.words}</small>
              </span>
              <span className={cx(offline && "nm-win-off")}>
                <Button
                  variant="secondary"
                  aria-label={`Show again, ${hidden.name}`}
                  aria-disabled={offline ? "true" : undefined}
                  onPress={() => {
                    if (!offline && !saving.busy) void show(hidden);
                  }}
                >
                  Show again
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="nm-win-said">
        {said}
      </p>
      {saving.failed && <Note>{lost}</Note>}
      <Refusal
        saving={saving}
        onLoad={() => {
          void onRefresh().then((now) => {
            if (now !== undefined) saving.say();
          });
        }}
        onShow={() => undefined}
      />
    </Frame>
  );
}
