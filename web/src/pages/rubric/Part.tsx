import type { CSSProperties, Ref } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { IconButton } from "../../components/IconButton";

type RubricPart = Schemas["RubricPart"];

/** An opened part as a picture (5C): one bar made of its items, each as wide as it is worth. */
export function Part({
  ref,
  part,
  gave,
  at,
  of,
  onClose,
}: {
  ref: Ref<HTMLElement>;
  part: RubricPart;
  /** With a story in the formula: what it was given. */
  gave: { title: string; line: string } | undefined;
  /** Its plate's column, and how many there are: where the tip points. */
  at: number;
  of: number;
  onClose: () => void;
}) {
  return (
    <section
      ref={ref}
      key={part.id}
      aria-labelledby="rb-part-name"
      className="rb-part"
      style={{ "--rb-at": at, "--rb-of": of } as CSSProperties}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <header>
        <h3 id="rb-part-name">
          {part.name} <small>{part.range}</small>
        </h3>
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
    </section>
  );
}

/** The bar with its names under the pieces; on the phone, and for a screen reader, the list. */
export function Bar({ items }: { items: readonly Schemas["RubricItem"][] }) {
  const zero = items.findIndex((i) => !i.below);
  return (
    <>
      <div aria-hidden="true" className="rb-bar">
        {items.map((item, i) => (
          <span
            key={`${String(i)}-${item.name}`}
            className={cx("rb-piece", item.below && "rb-below", i === zero && i > 0 && "rb-zero")}
            style={{ "--rb-share": item.share } as CSSProperties}
          >
            <b>{item.worth}</b>
            <span>{item.name}</span>
          </span>
        ))}
      </div>
      <ul className="rb-items" style={{ "--rb-half": items.length / 2 } as CSSProperties}>
        {items.map((item, i) => (
          <li key={`${String(i)}-${item.name}`}>
            {item.name} <b>{item.worth}</b>
          </li>
        ))}
      </ul>
    </>
  );
}
