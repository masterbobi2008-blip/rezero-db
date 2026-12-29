import { useEffect, useRef, type CSSProperties, type Ref } from "react";
import type { RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { IconButton } from "../../components/IconButton";
import { Change } from "../story/parts";
import { Bar } from "./Bar";
import { EditPart } from "./EditPart";

type RubricPart = Schemas["RubricPart"];

/** What changing a part needs from the page. */
export interface Editing {
  code: string;
  phone: boolean;
  offline: boolean;
  /** The part's fields are open. */
  open: boolean;
  onOpen: () => void;
  onCancel: () => void;
  onSaved: (saved: Schemas["RubricSaved"]) => Promise<void>;
  onRefresh: () => Promise<Pick<RubricView, "parts"> | undefined>;
}

/** An opened part as a picture (5C): one bar made of its items, each as wide as it is worth. */
export function Part({
  ref,
  part,
  gave,
  at,
  of,
  editing,
  onClose,
}: {
  ref: Ref<HTMLElement>;
  part: RubricPart;
  /** With a story in the formula: what it was given. */
  gave: { title: string; line: string } | undefined;
  /** Its plate's column, and how many there are: where the tip points. */
  at: number;
  of: number;
  /** None where nothing can be changed: an Archived version. */
  editing: Editing | undefined;
  onClose: () => void;
}) {
  // Back from the fields, the focus returns to the button that opened them.
  const head = useRef<HTMLElement>(null);
  const fields = editing?.open === true;
  const was = useRef(fields);
  useEffect(() => {
    if (was.current && !fields) head.current?.querySelector("button")?.focus();
    was.current = fields;
  }, [fields]);
  return (
    <section
      ref={ref}
      key={part.id}
      aria-labelledby="rb-part-name"
      className="rb-part"
      style={{ "--rb-at": at, "--rb-of": of } as CSSProperties}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        if (editing?.open === true) editing.onCancel();
        else onClose();
      }}
    >
      {editing?.open === true ? (
        <EditPart
          code={editing.code}
          part={part}
          phone={editing.phone}
          offline={editing.offline}
          onSaved={editing.onSaved}
          onRefresh={editing.onRefresh}
          onCancel={editing.onCancel}
        />
      ) : (
        <>
          <header ref={head}>
            <h3 id="rb-part-name">
              {part.name} <small>{part.range}</small>
            </h3>
            {editing !== undefined && (
              <Change
                offline={editing.offline}
                reason="You can edit when you’re back online"
                icon="pencil"
                aria-label={`Edit part: ${part.name}`}
                onPress={editing.onOpen}
              >
                Edit part
              </Change>
            )}
            <IconButton icon="close" label={`Close ${part.name}`} onPress={onClose} />
          </header>
          {part.items.length > 0 && <Bar items={part.items} />}
          {part.text.map((p) => (
            <p key={p} className="rb-text">
              {p}
            </p>
          ))}
          {part.note !== undefined && <p className="rb-text">{part.note}</p>}
          <p className="rb-gave">
            {gave !== undefined && (
              <>
                <b>
                  {gave.title}: {gave.line}
                </b>
                {". "}
              </>
            )}
            {part.gave}
          </p>
        </>
      )}
    </section>
  );
}
