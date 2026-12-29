import { Link } from "@tanstack/react-router";
import { useRef, useState, type CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { InfoIcon } from "../../components/InfoIcon";
import { BigDays } from "./BigDays";
import { useNumbering } from "./numbering";

type Numbers = Schemas["JourneyDayNumbers"];

/** How many side stories show before "Show all" (the quick round, 7). */
const firstStories = 8;

/** An opened arc: its dates and length, and how its days were spent, as one bar (pick 12C). */
export function ArcPanel({ arc: { panel, info } }: { arc: Schemas["JourneyArc"] }) {
  return (
    <section className="jn-opened jn-two" aria-labelledby="jn-open">
      <div>
        <h2 id="jn-open">{panel.title}</h2>
        <p className="jn-panel-dates">{panel.dates}</p>
        <p className="jn-panel-line">
          {panel.line}
          {info !== undefined && <InfoIcon info={info} from="journey" />}
        </p>
      </div>
      <div>
        <div aria-hidden="true" className="jn-bar">
          {panel.pieces.map((piece) => (
            <i
              key={piece.kind}
              data-kind={piece.kind}
              style={{ "--share": piece.days } as CSSProperties}
            />
          ))}
        </div>
        <ul className="jn-bar-words">
          {panel.pieces.map((piece) => (
            <li
              key={piece.kind}
              data-kind={piece.kind}
              style={{ "--share": piece.days } as CSSProperties}
            >
              {piece.words}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export interface BlockPanelProps {
  block: Schemas["JourneyBlock"];
  wide: boolean;
  phone: boolean;
  /** The day whose window hangs from the enlarged days. */
  marked: number | undefined;
  onDay: (day: number) => void;
}

/** An opened volume (pick 9B): its days, enlarged, with its numbers beside them. */
export function VolumePanel({ block, phone, marked, onDay }: BlockPanelProps) {
  const { panel } = block;
  return (
    <section className="jn-opened jn-two jn-volume" aria-labelledby="jn-open">
      <div className="jn-volume-head">
        <h2 id="jn-open">{panel.title}</h2>
        <p className="jn-panel-dates">{panel.dates}</p>
      </div>
      <div className="jn-volume-facts">
        <dl className="jn-facts">
          {panel.facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
        <Link to="/volumes/$number" params={{ number: String(block.number) }} className="jn-link">
          {panel.link}
        </Link>
      </div>
      <div className="jn-volume-days">
        <BigDays
          title={panel.title}
          days={panel.days}
          side={false}
          perLine={phone ? 21 : 31}
          marked={marked}
          onDay={onDay}
        />
      </div>
    </section>
  );
}

/** Opened side stories (pick 11C): a line per story, and with a finger their days above it. */
export function SidePanel({ block, wide, phone, marked, onDay }: BlockPanelProps) {
  const { panel } = block;
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const shown = all ? panel.stories : panel.stories.slice(0, firstStories);
  return (
    <section className="jn-opened" aria-labelledby="jn-open">
      <h2 id="jn-open">{panel.title}</h2>
      <p className="jn-panel-dates">{panel.dates}</p>
      {!wide && (
        <BigDays
          title={panel.title}
          days={panel.days}
          side
          perLine={phone ? 21 : 31}
          marked={marked}
          onDay={onDay}
        />
      )}
      <ul ref={list} aria-label="Stories, in the order you read them" className="jn-stories">
        {shown.map((story) => (
          <li key={story.id}>
            <Link to="/side-content/$id" params={{ id: story.id }} className="jn-story">
              <span className="jn-story-name">
                {story.reading && <span aria-hidden="true" className="jn-dot" />}
                {story.name}
              </span>
              <span className="jn-story-dates">{story.dates}</span>
              <span className="jn-story-days">{story.days}</span>
              <span className="jn-story-pages">{story.pages}</span>
            </Link>
          </li>
        ))}
      </ul>
      {panel.more !== undefined && !all && (
        <button
          type="button"
          className="jn-more"
          onClick={() => {
            setAll(true);
            // The first of the new ones takes the focus, where the button was.
            window.setTimeout(() => {
              const links = list.current?.querySelectorAll<HTMLElement>("a");
              links?.item(firstStories).focus({ preventScroll: true });
            }, 0);
          }}
        >
          {panel.more}
        </button>
      )}
    </section>
  );
}

/** The days read and not read, as numbers, in one numbering or the other (13A, 14B). */
export function DayNumbers({
  numbers,
  open,
  onToggle,
}: {
  numbers: Numbers;
  open: boolean;
  onToggle: () => void;
}) {
  const [numbering, setNumbering] = useNumbering();
  const lists = numbering === "own" ? numbers.own : numbers.whole;
  return (
    <div className="jn-day-numbers">
      <h3>
        <button
          type="button"
          className={cx("jn-fold", "jn-fold-inner")}
          aria-expanded={open}
          aria-controls="jn-day-numbers"
          onClick={onToggle}
        >
          Day numbers
          <Icon name={open ? "chevron-up" : "chevron-down"} size={20} />
        </button>
      </h3>
      <div id="jn-day-numbers" hidden={!open}>
        {open && (
          <>
            <div role="group" aria-label="Which numbering" className="jn-switch">
              <button
                type="button"
                aria-pressed={numbering === "whole"}
                onClick={() => {
                  setNumbering("whole");
                }}
              >
                Whole journey
              </button>
              <button
                type="button"
                aria-pressed={numbering === "own"}
                onClick={() => {
                  setNumbering("own");
                }}
              >
                {numbers.arc}
              </button>
            </div>
            <dl className="jn-lists">
              <div>
                <dt>{numbers.read}</dt>
                <dd>{lists.read}</dd>
              </div>
              <div>
                <dt>{numbers.notRead}</dt>
                <dd>{lists.notRead}</dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </div>
  );
}
