import type { CSSProperties } from "react";
import type { NamesView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import type { Sort } from "./address";
import type { Card, Found } from "./find";

// The name plates (phase 54, picks 1C to 5A): the leads large and medium with their ribbon, everyone
// else small, in groups. Places (phase 56) have one wide plate, medium ones for the rest, and a pin
// before the name. A plate is one button and says everything on it in its name.

export interface PlatesProps {
  view: NamesView;
  sort: Sort;
  /** Places, not people. */
  places: boolean;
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
  pin: boolean;
  onOpen: (id: string) => void;
}

/** What stands before a place's name. */
export const Pin = () => <Icon name="place" className="nm-pin" />;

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

/**
 * `word`: there is room for the word before the chip; without it the word comes after, as it is
 * read. `words`: what stands under the name.
 */
function LeadPlate({
  word,
  words,
  ...props
}: PlateProps & { word: boolean; words?: string | undefined }) {
  const { card, pin } = props;
  const under = words ?? card.words;
  const { average } = card;
  return (
    <button
      {...plateProps(props)}
      className="nm-plate nm-lead"
      aria-label={said(
        card.name,
        under,
        card.left,
        average &&
          (word
            ? `average ${average.shown}, ${average.band.label}`
            : `${average.shown} average, ${average.band.label}`),
      )}
    >
      <b>
        {pin && <Pin />}
        {card.name}
      </b>{" "}
      <span className="nm-plate-count">{under}</span> <Foot card={card} word={word} />
    </button>
  );
}

/** The ribbon over what is still to read and the average. */
function Foot({ card, word }: { card: Card; word: boolean }) {
  return (
    <span className="nm-plate-foot">
      <Ribbon share={card.share ?? "0"} />
      <span className="nm-plate-line">
        <span>{card.left}</span>{" "}
        {card.average !== undefined && (
          <span aria-hidden="true" className="nm-plate-average">
            {word && "average "}
            <ScoreChip score={card.average} size="compact" hint={false} />
          </span>
        )}
      </span>
    </span>
  );
}

/** The place with the most stories, over the whole width, with the best one still to read there. */
function WidePlate({
  word,
  best,
  ...props
}: PlateProps & { word: boolean; best: Schemas["NameStory"] | undefined }) {
  const { card } = props;
  const { average } = card;
  return (
    <button
      {...plateProps(props)}
      className="nm-plate nm-lead nm-wide"
      aria-label={said(
        card.name,
        card.words,
        card.left,
        average && (word ? `average ${average.shown}` : average.shown),
        best && "Best still to read",
        best?.score?.shown,
        best?.title,
        // The bands last: what is read out before them is what the plate shows, in its order.
        average && `the average${word ? "" : `, ${average.shown},`} in band ${average.band.range}`,
        best?.score && `the best in band ${best.score.band.range}`,
      )}
    >
      <span className="nm-wide-name">
        <b>
          <Pin />
          {card.name}
        </b>{" "}
        <span className="nm-plate-count">{card.words}</span>
      </span>{" "}
      <Foot card={card} word={word} />{" "}
      {best !== undefined && (
        <span className="nm-wide-best">
          <small>Best still to read</small>{" "}
          <span>
            {best.score !== undefined && (
              <span aria-hidden="true">
                <ScoreChip score={best.score} size="compact" hint={false} />
              </span>
            )}{" "}
            <span className="nm-wide-story">{best.title}</span>
          </span>
        </span>
      )}
    </button>
  );
}

function SmallPlate({ sort, also, ...props }: PlateProps & { sort: Sort; also?: string }) {
  const { card, pin } = props;
  const value = {
    stories: { said: card.words, shown: card.count },
    name: { said: card.words, shown: card.count },
    met: { said: card.met?.short, shown: card.met?.short },
    average: {
      said: scoreOf(card) ?? "no average",
      shown:
        card.average === undefined ? (
          pin && card.opened === undefined ? undefined : (
            "–"
          )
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
        {pin && <Pin />}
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

export function Plates({
  view,
  sort,
  places,
  found,
  size,
  open,
  beside,
  onOpen,
  times,
}: PlatesProps) {
  const byId = new Map(view.names.map((c) => [c.id, c]));
  const props = (card: Card): PlateProps => ({
    card,
    open: open === card.id,
    at: times?.get(card.id),
    pin: places,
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
  const roomy = size === "laptop" && !beside;
  const row = (cards: readonly Card[], className: string, word: boolean) =>
    cards.length > 0 && (
      <ul className={cx("nm-grid", className)}>
        {cards.map((card) => (
          <li key={card.id}>
            <LeadPlate
              {...props(card)}
              word={word}
              words={sort === "met" ? card.wordsMet : undefined}
            />
          </li>
        ))}
      </ul>
    );
  return (
    <>
      {places ? (
        leads.map((card) => (
          <ul key={card.id} className="nm-grid nm-grid-large nm-grid-wide">
            <li>
              <WidePlate
                {...props(card)}
                word={!beside}
                best={card.nextBest === undefined ? undefined : view.stories[card.nextBest]}
              />
            </li>
          </ul>
        ))
      ) : (
        <>
          {row(leads.slice(0, large[size]), "nm-grid-large", !beside)}
          {row(leads.slice(large[size]), "nm-grid-medium", roomy)}
        </>
      )}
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
          {group.plates === "medium"
            ? row(
                group.names.flatMap((id) => byId.get(id) ?? []),
                "nm-grid-medium",
                roomy,
              )
            : small(group.names.flatMap((id) => ({ card: byId.get(id) as Card })))}
        </section>
      ))}
    </>
  );
}
