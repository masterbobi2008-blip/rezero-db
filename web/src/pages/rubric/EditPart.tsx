import { useEffect, useRef, useState } from "react";
import { changeRubricPart, type RubricResult, type RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { Note } from "../names/Frame";
import { lost, useSaving } from "../names/saving";
import { Pieces, type Piece } from "./Bar";
import { Cell, Problem } from "./Cell";
import { useUnsaved } from "./unsaved";

type Part = Schemas["RubricPart"];
type Refused = Extract<RubricResult, { kind: "refused" }>;
type Item = Schemas["RubricItemTyped"] & { key: number };

const mostItems = 12;

interface Typed {
  name: string;
  from: string;
  to: string;
  items: Item[];
  note: string;
  text: string;
}

const opened = ({ name, from, to, items, note, text }: Part["edit"]): Typed => ({
  name,
  from,
  to,
  items: items.map((item, key) => ({ ...item, key })),
  note,
  text,
});

/** The items without the page's own keys: what is compared and sent. */
const plain = ({ items, ...rest }: Typed) => ({
  ...rest,
  items: items.map(({ name, worth }) => ({ name, worth })),
});

/** The bar as it is typed: a worth that isn't a number yet has no piece. */
function pieces(items: readonly Item[]): Piece[] {
  const drawn = items.flatMap(({ name, worth }): Piece[] => {
    const said = worth.trim().replace("-", "−");
    const width = said.replace(/^[+−]/, "").replace(",", ".");
    if (!/^\d{0,3}(\.\d{0,2})?$/.test(width) || !/[1-9]/.test(width)) return [];
    return [{ name, worth: said, share: width, below: said.startsWith("−") }];
  });
  return [...drawn.filter((p) => p.below), ...drawn.filter((p) => !p.below)];
}

/** A part turned into fields, in place (15B). It opens with the text the page showed and carries
 * that text's stamp, so a change made meanwhile on another device is never written over unseen. */
export function EditPart({
  code,
  part,
  phone,
  offline,
  onSaved,
  onRefresh,
  onCancel,
}: {
  code: string;
  part: Part;
  phone: boolean;
  offline: boolean;
  onSaved: (saved: Schemas["RubricSaved"]) => Promise<void>;
  onRefresh: () => Promise<Pick<RubricView, "parts"> | undefined>;
  onCancel: () => void;
}) {
  const [start, setStart] = useState(part.edit);
  const [typed, setTyped] = useState(() => opened(part.edit));
  const saving = useSaving<Schemas["RubricSaved"], Refused>();
  const form = useRef<HTMLFormElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const added = useRef(start.items.length);
  const wanted = useRef<string>(undefined);
  const dirty = JSON.stringify(plain(typed)) !== JSON.stringify(plain(opened(start)));
  const unsaved = useUnsaved(dirty, phone);
  const { problems, refused } = saving;

  useEffect(() => {
    head.current?.focus({ preventScroll: true });
  }, []);
  // After a row came or went, the cursor goes where the work goes on.
  useEffect(() => {
    if (wanted.current === undefined) return;
    form.current?.querySelector<HTMLElement>(wanted.current)?.focus();
    wanted.current = undefined;
  });

  const change = (next: Partial<Typed>) => {
    setTyped((was) => ({ ...was, ...next }));
    // What was wrong with a field is taken back once it changes.
    if (Object.keys(problems).length > 0) {
      saving.say(
        Object.fromEntries(Object.entries(problems).filter(([field]) => !(field in next))),
      );
    }
  };
  const item = (key: number, next: Partial<Item>) => {
    change({ items: typed.items.map((i) => (i.key === key ? { ...i, ...next } : i)) });
  };
  const save = async (stamp: string) => {
    if (saving.busy || off) return;
    const saved = await saving.send({ ...plain(typed), stamp }, (body) =>
      changeRubricPart(code, part.code, body),
    );
    if (saved === undefined) return;
    unsaved.leave();
    await onSaved(saved);
  };
  const showNew = async () => {
    const now = (await onRefresh())?.parts.find((p) => p.code === part.code);
    if (now === undefined) {
      saving.say({ items: lost });
      return;
    }
    setStart(now.edit);
    setTyped(opened(now.edit));
    saving.say();
  };
  // A save that didn't get through makes the app count as offline; it may be tried again at once.
  const off = offline && !saving.failed;
  const problem = (field: string) => `rb-problem-${field}`;

  return (
    <form
      ref={form}
      noValidate
      className="rb-edit"
      onSubmit={(e) => {
        e.preventDefault();
        void save(start.stamp);
      }}
    >
      <h3 ref={head} id="rb-part-name" tabIndex={-1}>
        Edit {part.name}
      </h3>
      <Pieces items={pieces(typed.items)} />
      {!start.nameFixed && (
        <>
          <Cell
            label="Name"
            value={typed.name}
            most={80}
            invalid={problems.name !== undefined}
            describedBy={problems.name === undefined ? undefined : problem("name")}
            onChange={(name) => {
              change({ name });
            }}
          />
          {problems.name !== undefined && <Problem id={problem("name")}>{problems.name}</Problem>}
        </>
      )}
      <div className="rb-range-cells">
        {(["from", "to"] as const).map((end) => (
          <Cell
            key={end}
            label={end === "from" ? "From" : "To"}
            number
            value={typed[end]}
            most={12}
            invalid={problems[end] !== undefined}
            describedBy={problems[end] === undefined ? undefined : problem(end)}
            onChange={(value) => {
              change({ [end]: value });
            }}
          />
        ))}
      </div>
      {problems.from !== undefined && <Problem id={problem("from")}>{problems.from}</Problem>}
      {problems.to !== undefined && <Problem id={problem("to")}>{problems.to}</Problem>}
      <div
        role="group"
        aria-labelledby="rb-items-label"
        aria-describedby={problems.items === undefined ? undefined : problem("items")}
      >
        <p id="rb-items-label" className="rb-label">
          Items, and what each is worth
        </p>
        <div className="rb-item-rows">
          {typed.items.map((i, at) => {
            const called = i.name.trim() === "" ? `item ${String(at + 1)}` : i.name.trim();
            return (
              <div key={i.key} data-item={i.key} className="rb-item-row">
                <Cell
                  label={`Item ${String(at + 1)}`}
                  quiet
                  value={i.name}
                  most={80}
                  onChange={(name) => {
                    item(i.key, { name });
                  }}
                />
                <Cell
                  label={`What ${called} is worth`}
                  quiet
                  number
                  value={i.worth}
                  most={12}
                  onChange={(worth) => {
                    item(i.key, { worth });
                  }}
                />
                <IconButton
                  icon="bin"
                  label={`Remove ${called}`}
                  onPress={() => {
                    const next = typed.items[at + 1] ?? typed.items[at - 1];
                    wanted.current =
                      next === undefined
                        ? "[data-add-row] button"
                        : `[data-item="${String(next.key)}"] input`;
                    change({ items: typed.items.filter((other) => other.key !== i.key) });
                  }}
                />
              </div>
            );
          })}
          {typed.items.length < mostItems && (
            <div data-add-row>
              <Button
                variant="secondary"
                onPress={() => {
                  const key = added.current++;
                  wanted.current = `[data-item="${String(key)}"] input`;
                  change({ items: [...typed.items, { key, name: "", worth: "" }] });
                }}
              >
                <Icon name="plus" />
                Add item
              </Button>
            </div>
          )}
        </div>
      </div>
      {problems.items !== undefined && <Problem id={problem("items")}>{problems.items}</Problem>}
      {start.items.length === 0 && (
        <Cell
          label="Text"
          lines
          value={typed.text}
          most={2000}
          onChange={(text) => {
            change({ text });
          }}
        />
      )}
      <Cell
        label="Note"
        value={typed.note}
        most={1000}
        onChange={(note) => {
          change({ note });
        }}
      />
      {refused !== undefined && (
        <div role="alert" className="rb-changed">
          <p>
            <b>{refused.words}</b>
          </p>
          <p>Your changes aren’t saved yet.</p>
          <div>
            <Button variant="secondary" onPress={() => void showNew()}>
              Show the new text
            </Button>
            {refused.stamp !== undefined && (
              <Button variant="secondary" onPress={() => void save(refused.stamp ?? start.stamp)}>
                Save mine instead
              </Button>
            )}
          </div>
        </div>
      )}
      {saving.failed && <Note>{lost}</Note>}
      <div className={cx("rb-edit-buttons", off && "nm-win-off")}>
        <Button variant="secondary" onPress={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          isPending={saving.busy}
          pendingLabel="Saving…"
          aria-disabled={off || refused !== undefined ? "true" : undefined}
        >
          Save changes
        </Button>
      </div>
      {unsaved.window}
    </form>
  );
}
