import type { CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";

/** A part's bar (5C): one piece per item, as wide as it is worth, its name under it. */

export type Piece = Schemas["RubricItem"];

/** The drawing alone. What each is worth stands in the list or the fields beside it. */
export function Pieces({ items }: { items: readonly Piece[] }) {
  const zero = items.findIndex((i) => !i.below);
  if (items.length === 0) return null;
  return (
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
  );
}

/** The bar with its names under the pieces; on the phone, and for a screen reader, the list. */
export function Bar({ items }: { items: readonly Piece[] }) {
  return (
    <>
      <Pieces items={items} />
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
