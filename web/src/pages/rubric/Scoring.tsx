import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { glideTo } from "../journey/glide";
import { Change } from "../story/parts";
import type { Change as ChangeAddress } from "./address";
import { Reason } from "./Reason";
import { span } from "./RubricPage";

/** Your scoring (7A, 8C, 9C, 11B): two figures, what was given to each part, the smaller figures
 * behind a line, the seven groups and the stories without a score. */
export function Scoring({
  view,
  more,
  smooth,
  offline,
  onChange,
  onRefresh,
}: {
  view: RubricView;
  more: boolean;
  smooth: boolean;
  offline: boolean;
  onChange: ChangeAddress;
  onRefresh: () => Promise<unknown>;
}) {
  const navigate = useNavigate();
  const { scoring } = view;
  if (view.stories.length === 0) {
    return (
      <>
        <h2 className="sr-only">Your scoring</h2>
        <div className="rb-empty">
          <h3>No ratings yet</h3>
          <p>Rate a side story and your scoring shows up here.</p>
          <Button onPress={() => void navigate({ to: "/side-content" })}>Open Side content</Button>
        </div>
      </>
    );
  }
  return (
    <>
      <h2 className="sr-only">Your scoring</h2>
      <dl className="rb-two">
        <div>
          <dt>{scoring.ratedLabel}</dt>
          <dd>{scoring.rated}</dd>
        </div>
        <div>
          <dt>average score</dt>
          <dd>{scoring.average}</dd>
        </div>
      </dl>
      <div aria-hidden="true" className="rb-axis">
        <span>−3</span>
        <span>0</span>
        <span>+5</span>
      </div>
      {view.parts.map((part, i) => (
        <Row key={part.id} part={part} at={i} />
      ))}
      <More scoring={scoring} open={more} smooth={smooth} onChange={onChange} />
      <h2 className="rb-h2">Scores by group</h2>
      <ul className="rb-groups">
        {scoring.groups.map((g, i) => (
          <li key={g.key} style={{ "--rb-i": i, "--rb-share": g.share } as CSSProperties}>
            {g.count > 0 ? (
              <Link
                to="/stats"
                search={{ chart: "scores", group: g.key }}
                aria-label={g.label}
                className="rb-group"
              >
                <Group group={g} />
              </Link>
            ) : (
              <span className="rb-group">
                <Group group={g} />
              </span>
            )}
          </li>
        ))}
      </ul>
      <Link to="/stats" search={{ chart: "scores" }} className="rb-link">
        Open the scores on Stats
      </Link>
      {scoring.unscored.reasons.length > 0 && (
        <Unscored unscored={scoring.unscored} offline={offline} onRefresh={onRefresh} />
      )}
    </>
  );
}

function Group({ group }: { group: Schemas["RubricGroup"] }) {
  return (
    <>
      <span className="rb-range">{group.range}</span>{" "}
      <span className="rb-group-bar">
        {group.count > 0 && <i style={{ background: `var(--band-${String(group.band)})` }} />}
        <b>{group.count}</b>
      </span>
    </>
  );
}

/** A part from the lowest to the highest value given, with a mark at the average. */
function Row({ part, at }: { part: Schemas["RubricPart"]; at: number }) {
  const spread = part.spread[0];
  if (spread === undefined) return null;
  const end = (word: string, extreme: Schemas["RubricExtreme"]) => (
    <Link to="/side-content/$id" params={{ id: extreme.story }} aria-label={extreme.label}>
      {extreme.value} <small>{word}</small>
    </Link>
  );
  return (
    <div className="rb-row" style={{ "--rb-i": at } as CSSProperties}>
      <h3>
        {part.name} <small>{part.range}</small>
      </h3>
      <div aria-hidden="true" className="rb-scale">
        <i className="rb-track" style={span(part.track)} />
        <i className="rb-scale-zero" />
        {spread.bars.map((bar) => (
          <i
            key={String(bar.below)}
            className={cx("rb-fill", bar.below && "rb-below")}
            style={span(bar)}
          />
        ))}
        <i className="rb-average" style={{ left: `${spread.average}%` }} />
      </div>
      <div className="rb-ends">
        {end("lowest", spread.lowest)}{" "}
        <span>
          {spread.mean} <small>average</small>
        </span>{" "}
        {end("highest", spread.highest)}
      </div>
    </div>
  );
}

/** How many stand at 10.00 and how many are worth it, behind a line. */
function More({
  scoring,
  open,
  smooth,
  onChange,
}: {
  scoring: Schemas["RubricScoring"];
  open: boolean;
  smooth: boolean;
  onChange: ChangeAddress;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (!open || !pressed.current) return;
    pressed.current = false;
    if (box.current !== null) glideTo(box.current, smooth);
  }, [open, smooth]);
  const { ten, worth } = scoring;
  const [first] = worth.not;
  const words = (
    <>
      <b>{worth.value}</b> {worth.label}
    </>
  );
  const arrow = <Icon name="chevron-right" size={16} />;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        className={cx("rb-fold", open && "rb-fold-open")}
        onClick={() => {
          pressed.current = !open;
          onChange({ more: open ? undefined : "open" });
        }}
      >
        <span>More figures</span>
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </button>
      {open && (
        <div ref={box} className="rb-facts">
          <Link to="/rankings" className="rb-fact">
            <b>{ten}</b> at 10.00
            {arrow}
          </Link>
          {worth.value !== "" &&
            (worth.not.length > 1 ? (
              <div className="rb-fact rb-fact-list">
                <p>{words}</p>
                <Chips stories={worth.not} />
              </div>
            ) : first !== undefined ? (
              <Link to="/side-content/$id" params={{ id: first.id }} className="rb-fact">
                {words}
                {arrow}
              </Link>
            ) : (
              <Link to="/rankings" className="rb-fact">
                {words}
                {arrow}
              </Link>
            ))}
        </div>
      )}
    </>
  );
}

const few = 6;
const many = 8;

/** Stories as chips that open their page; a long group shows a few of them first. */
function Chips({
  stories,
  children,
}: {
  stories: readonly Schemas["RubricStoryRef"][];
  children?: ReactNode;
}) {
  const [all, setAll] = useState(false);
  const shown = all || stories.length <= many ? stories : stories.slice(0, few);
  return (
    <ul className="rb-chips">
      {shown.map((s) => (
        <li key={s.id}>
          <Link to="/side-content/$id" params={{ id: s.id }}>
            {s.title}
          </Link>
        </li>
      ))}
      {shown.length < stories.length && (
        <li>
          <button
            type="button"
            onClick={() => {
              setAll(true);
            }}
          >
            Show all {stories.length}
          </button>
        </li>
      )}
      {children}
    </ul>
  );
}

/** The stories without a score by reason; the ones without a reason can be given one in place. */
function Unscored({
  unscored,
  offline,
  onRefresh,
}: {
  unscored: Schemas["RubricUnscored"];
  offline: boolean;
  onRefresh: () => Promise<unknown>;
}) {
  const [writing, setWriting] = useState(false);
  const add = useRef<HTMLLIElement>(null);
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !writing) add.current?.querySelector("button")?.focus();
    was.current = writing;
  }, [writing]);
  return (
    <>
      <h2 className="rb-h2">{unscored.heading}</h2>
      {unscored.reasons.map((r) => (
        <div key={`${r.kind}-${r.reason}`} className="rb-reason">
          <div>
            <h3>{r.reason}</h3>
            <p>{r.words}</p>
          </div>
          <div>
            <Chips stories={r.stories}>
              {r.kind === "none" && !writing && (
                <li ref={add} className="rb-add-reason">
                  <Change
                    offline={offline}
                    reason="You can add a reason when you’re back online"
                    icon="plus"
                    onPress={() => {
                      setWriting(true);
                    }}
                  >
                    Add reason
                  </Change>
                </li>
              )}
            </Chips>
            {r.kind === "none" && writing && (
              <Reason
                stories={r.stories}
                offline={offline}
                onRefresh={onRefresh}
                onClose={() => {
                  setWriting(false);
                }}
              />
            )}
          </div>
        </div>
      ))}
    </>
  );
}
