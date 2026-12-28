import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { IconButton } from "../../components/IconButton";
import { ScoreChip } from "../../components/ScoreChip";
import { StatusIcon } from "../../components/StatusIcon";
import type { Part } from "./address";
import type { Card } from "./find";
import { Dots, type DotsItem } from "./Menus";
import { Pin, Ribbon } from "./Plates";
import type { InSideContent } from "./words";

// An opened name (phase 54, picks 6B, 7C and 8B): the panel beside the plates on the laptop, the
// inside of a sheet elsewhere. Its head, facts, switch and foot stay; the list scrolls.

/** How many stories show before "Show all". */
const few = 6;

const parts: readonly [Part, string, keyof Schemas["NameCounts"]][] = [
  ["to_read", "To read", "toRead"],
  ["read", "Read", "read"],
  ["all", "All", "all"],
];

const emptyWords: Record<Part, string> = {
  to_read: "Nothing left to read.",
  read: "Nothing read yet.",
  all: "",
};

/** A name, or a camp: a camp has no other names and no "First seen". */
export type OpenedCard = Pick<Card, "id" | "name" | "share" | "average" | "opened"> &
  Partial<Pick<Card, "also" | "met">>;

export interface OpenedProps {
  card: OpenedCard;
  stories: readonly Schemas["NameStory"][];
  /** A pin before the name, for a place. */
  pin?: boolean;
  /** Say of each story where it belongs. */
  after?: boolean;
  /** Side content, filtered by this one. */
  filter: (id: string) => InSideContent;
  /** The part of the switch from the address; unset for the one the server opens on. */
  part: Part | undefined;
  onPart: (part: Part) => void;
  onClose: () => void;
  /** "Tidy up"; nothing is tidied up on a camp. */
  menu?: readonly DotsItem[];
  onMenu?: (id: string) => void;
  headingId?: string;
}

export function Opened({
  card,
  stories,
  pin = false,
  after = false,
  filter,
  part,
  onPart,
  onClose,
  menu,
  onMenu,
  headingId,
}: OpenedProps) {
  const { opened } = card;
  const now = part ?? opened?.opensOn ?? "all";
  return (
    <>
      <div className="nm-open-head">
        <div>
          <h2 id={headingId}>
            {pin && <Pin />}
            {card.name}
          </h2>
          {card.also !== undefined && card.also.length > 0 && <p>also {card.also.join(", ")}</p>}
        </div>
        {menu !== undefined && onMenu !== undefined && (
          <Dots label={`Tidy up ${card.name}`} items={menu} onAction={onMenu} quiet />
        )}
        <IconButton icon="close" label="Close" onPress={onClose} />
      </div>
      {opened === undefined ? (
        <div className="nm-open-facts nm-open-none">
          {card.met !== undefined && <p>{card.met.words}</p>}
          <p>In no side story so far</p>
        </div>
      ) : (
        <>
          <div className="nm-open-facts">
            <Ribbon share={card.share ?? "0"} />
            {opened.facts.map((fact) => (
              <p key={fact}>{fact}</p>
            ))}
            {(card.average !== undefined || card.met !== undefined) && (
              <div className="nm-open-scores">
                {card.average !== undefined && opened.best !== undefined && (
                  <p>
                    <ScoreChip score={card.average} size="compact" /> average,{" "}
                    <ScoreChip score={opened.best} size="compact" /> best
                  </p>
                )}
                {card.met !== undefined && <p className="nm-open-met">{card.met.words}</p>}
              </div>
            )}
          </div>
          <div role="group" aria-label="Which stories" className="nm-switch">
            {parts.map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                aria-pressed={now === key}
                onClick={() => {
                  onPart(key);
                }}
              >
                {label} {opened.counts[count]}
              </button>
            ))}
          </div>
          <List
            key={`${card.id} ${now}`}
            card={card}
            after={after}
            filter={filter}
            part={now}
            entries={opened.stories}
            stories={stories}
            total={opened.counts[parts.find(([key]) => key === now)?.[2] ?? "all"]}
          />
        </>
      )}
    </>
  );
}

function List({
  card,
  after,
  filter,
  part,
  entries,
  stories,
  total,
}: {
  card: OpenedCard;
  after: boolean;
  filter: OpenedProps["filter"];
  part: Part;
  entries: readonly Schemas["NameEntry"][];
  stories: readonly Schemas["NameStory"][];
  total: string;
}) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const shown = entries.flatMap((entry) => {
    const story = stories[entry.story];
    return story !== undefined && (part === "all" || story.part === part) ? [{ entry, story }] : [];
  });
  // The button goes away with the press, so the focus goes on to the first story it brought.
  useEffect(() => {
    if (all) list.current?.querySelectorAll("a").item(few).focus();
  }, [all]);
  return (
    <>
      {shown.length === 0 ? (
        <p className="nm-open-empty">{emptyWords[part]}</p>
      ) : (
        <ul ref={list} className="nm-open-list">
          {(all ? shown : shown.slice(0, few)).map(({ entry, story }) => (
            <li key={story.id}>
              <Link to="/side-content/$id" params={{ id: story.id }} className="nm-story">
                {story.score === undefined ? (
                  <span className="nm-story-none">No score</span>
                ) : (
                  <ScoreChip score={story.score} size="compact" />
                )}
                <span className="nm-story-in">
                  <span className="nm-story-title">{story.title}</span>
                  <span className="nm-story-line">
                    {entry.role !== undefined && <Role role={entry.role} />}
                    {after && story.after !== undefined && (
                      <span className="nm-story-status">
                        <svg viewBox="0 0 24 24" aria-hidden="true" className="nm-bookmark">
                          <path d="M6.5 3.5h11v17L12 16.5l-5.5 4z" />
                        </svg>
                        {story.after}
                      </span>
                    )}
                    {story.status === "reading" ? (
                      <span>
                        <i className="nm-ember" />
                        {story.words}
                      </span>
                    ) : (
                      part === "all" && (
                        <span className="nm-story-status">
                          <StatusIcon status={story.status} decorative />
                          {story.words}
                        </span>
                      )
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="nm-open-foot">
        {!all && shown.length > few && (
          <button
            type="button"
            onClick={() => {
              setAll(true);
            }}
          >
            Show all {total}
          </button>
        )}
        <Link to="/side-content" search={filter(card.id)}>
          See them on Side content
        </Link>
      </div>
    </>
  );
}

/** Main or supporting: a star or a dot in a colour of its own, each with its word. */
function Role({ role }: { role: NonNullable<Schemas["NameEntry"]["role"]> }) {
  return (
    <span className={cx(role === "main" && "nm-role-main")}>
      {role === "main" ? (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="nm-star">
          <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z" />
        </svg>
      ) : (
        <i className="nm-dot" />
      )}
      {role === "main" ? "Main character" : "Supporting"}
    </span>
  );
}
