import type { CSSProperties } from "react";
import type { RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import type { Change } from "./address";

type Card = Schemas["RubricVersionCard"];

const tags: Record<Card["status"], string> = {
  current: "Current",
  draft: "Draft",
  archived: "Archived",
};

/** Every version (12B): the Current one as a large plate, the others small beside it. */
export function Versions({ view, onChange }: { view: RubricView; onChange: Change }) {
  const [first, ...rest] = view.versions;
  return (
    <>
      <div className="rb-versions-head">
        <h2>Versions</h2>
        <p className="rb-later">Adding and changing versions: comes later.</p>
      </div>
      <div className="rb-versions">
        {first !== undefined && (
          <Plate
            card={first}
            at={0}
            large
            onOpen={() => {
              onChange({ show: undefined }, true);
            }}
          />
        )}
        <div className="rb-others">
          {rest.map((card, i) => (
            <Plate key={card.code} card={card} at={i + 1} />
          ))}
        </div>
      </div>
    </>
  );
}

function Plate({
  card,
  at,
  large = false,
  onOpen,
}: {
  card: Card;
  at: number;
  large?: boolean;
  onOpen?: () => void;
}) {
  return (
    <article
      className={cx("rb-version", large && "rb-version-large")}
      style={{ "--rb-i": at } as CSSProperties}
    >
      <p className="rb-version-top">
        <b>{card.code}</b>{" "}
        <span className={`rb-pill rb-pill-${card.status}`}>{tags[card.status]}</span>
      </p>
      <h3>
        {onOpen === undefined ? (
          card.name
        ) : (
          <button type="button" onClick={onOpen}>
            {card.name}
          </button>
        )}
      </h3>
      <p className="rb-version-line">{card.line}</p>
      <p className="rb-version-formula">{card.formula}</p>
    </article>
  );
}
