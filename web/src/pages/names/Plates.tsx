import type { CSSProperties } from "react";
import type { NamesView } from "../../api/client";
import { cx } from "../../components/cx";
import { ScoreChip } from "../../components/ScoreChip";
import type { Sort } from "./address";
import type { Card, Found } from "./find";

// The name plates (phase 54, picks 1C to 5A): the leads large and medium with their ribbon, everyone
// else small, in groups. A plate is one button and says everything on it in its name.

export interface PlatesProps {
  view: NamesView;
  sort: Sort;
  /** While searching: the ones that match, all small. */
  found: readonly Found[] | undefined;
  size: "laptop" | "tablet" | "phone";
  open: string | undefined;
  /** The panel stands beside them, so they are narrower. */
  beside: boolean;
  onOpen: (id: string) => void;
  /** When each comes in the first opening. */
  times: ReadonlyMap<string, number> | undefined;
}

/** How many of the leads are large; the others are medium. */
const large = { laptop: 3, tablet: 3, phone: 1 } as const;

interface PlateProps {
  card: Card;
  open: boolean;
  at: number | undefined;
  onOpen: (id: string) => void;
}

const plateProps = ({ card, open, at, onOpen }: PlateProps) => ({
  type: "button" as const,
  "aria-expanded": open,
  "data-name": card.id,
  "data-flip": card.id,
  style: at === undefined ? undefined : ({ "--nm-at": `${String(at)}ms` } as CSSProperties),
  onClick: () => {
    onOpen(card.id);
  },
});

/** The read stories as a share of all. */
export function Ribbon({ share }: { share: string }) {
  return (
    <span aria-hidden="true" className="nm-ribbon">
      <i style={{ width: `${share}%` }} />
    </span>
  );
}

/** A plate's name is everything on it, with the pauses a screen reader needs. */
const said = (...parts: (string | undefined)[]) =>
  parts.filter((part) => part !== undefined).join(", ");

/** A score with its band, as its chip shows and says it. */
const scoreOf = ({ average }: Card) =>
  average === undefined ? undefined : `${average.shown}, ${average.band.label}`;

/** `word`: there is room for the word before the chip; without it the word comes after, as it is read. */
function LeadPlate({ word, ...props }: PlateProps & { word: boolean }) {
  const { card } = props;
  const { average } = card;
  return (
    <button
      {...plateProps(props)}
      className="nm-plate nm-lead"
      aria-label={said(
        card.name,
        card.words,
        card.left,
        average &&
          (word
            ? `average ${average.shown}, ${average.band.label}`
            : `${average.shown} average, ${average.band.label}`),
      )}
    >
      <b>{card.name}</b> <span className="nm-plate-count">{card.words}</span>{" "}
      <span className="nm-plate-foot">
        <Ribbon share={card.share ?? "0"} />
        <span className="nm-plate-line">
          <span>{card.left}</span>{" "}
          {average !== undefined && (
            <span aria-hidden="true" className="nm-plate-average">
              {word && "average "}
              <ScoreChip score={average} size="compact" hint={false} />
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

function SmallPlate({ sort, also, ...props }: PlateProps & { sort: Sort; also?: string }) {
  const { card } = props;
  const value = {
    stories: { said: card.words, shown: card.count },
    name: { said: card.words, shown: card.count },
    met: { said: card.met?.short, shown: card.met?.short },
    average: {
      said: scoreOf(card) ?? "no average",
      shown:
        card.average === undefined ? (
          "–"
        ) : (
          <ScoreChip score={card.average} size="compact" hint={false} />
        ),
    },
  }[sort];
  return (
    <button
      {...plateProps(props)}
      className="nm-plate nm-small"
      aria-label={said(card.name, also === undefined ? undefined : `also ${also}`, value.said)}
    >
      <span className="nm-small-name">
        {card.name} {also !== undefined && <small>also {also}</small>}
      </span>{" "}
      {value.shown !== undefined && (
        <span aria-hidden="true" className="nm-small-value">
          {value.shown}
        </span>
      )}
    </button>
  );
}

export function Plates({ view, sort, found, size, open, beside, onOpen, times }: PlatesProps) {
  const byId = new Map(view.names.map((c) => [c.id, c]));
  const props = (card: Card): PlateProps => ({
    card,
    open: open === card.id,
    at: times?.get(card.id),
    onOpen,
  });
  const small = (cards: readonly Found[]) => (
    <ul className="nm-grid nm-grid-small">
      {cards.map(({ card, also }) => (
        <li key={card.id}>
          <SmallPlate {...props(card)} sort={sort} also={also} />
        </li>
      ))}
    </ul>
  );
  if (found !== undefined) return small(found);

  const leads = view.leads.flatMap((id) => byId.get(id) ?? []);
  const groups = view.sorts.find((s) => s.key === sort)?.groups ?? [];
  const row = (cards: readonly Card[], className: string, word: boolean) =>
    cards.length > 0 && (
      <ul className={cx("nm-grid", className)}>
        {cards.map((card) => (
          <li key={card.id}>
            <LeadPlate {...props(card)} word={word} />
          </li>
        ))}
      </ul>
    );
  return (
    <>
      {row(leads.slice(0, large[size]), "nm-grid-large", !beside)}
      {row(leads.slice(large[size]), "nm-grid-medium", size === "laptop" && !beside)}
      {groups.map((group, i) => (
        <section
          key={i}
          aria-labelledby={group.heading === undefined ? undefined : `nm-g-${String(i)}`}
        >
          {group.heading !== undefined && (
            <div className="nm-group-head">
              <h2 id={`nm-g-${String(i)}`}>{group.heading}</h2>
              <span>{group.words}</span>
            </div>
          )}
          {small(group.names.flatMap((id) => ({ card: byId.get(id) as Card })))}
        </section>
      ))}
    </>
  );
}
