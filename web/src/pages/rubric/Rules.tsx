import { useEffect, useRef, type CSSProperties } from "react";
import type { RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { glideTo } from "../journey/glide";
import { lastStory, rememberStory, type Change, type RubricSearch } from "./address";
import { ChooseStory } from "./ChooseStory";
import { useFlight } from "./flight";
import { Part, type Editing } from "./Part";
import type { Size } from "./RubricPage";

type Story = Schemas["RubricStory"];

/** The rules (3B, 4B, 5C, 6B): one large formula, in words or with a story's numbers, its parts as
 * plates under it and the open part under them. */
export function Rules({
  view,
  search,
  size,
  smooth,
  arriving,
  editing,
  onChange,
}: {
  view: RubricView;
  search: RubricSearch;
  size: Size;
  /** Scrolling may glide (Motion Full). */
  smooth: boolean;
  /** The parts rise into the formula. */
  arriving: boolean;
  editing: Editing;
  onChange: Change;
}) {
  const story = view.stories.find((s) => s.id === search.story);
  const open = view.parts.findIndex((p) => p.code === search.part);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const pressed = useRef(false);
  useFlight(root, arriving, view, size);

  useEffect(() => {
    if (open < 0 || !pressed.current) return;
    pressed.current = false;
    if (panel.current !== null) glideTo(panel.current, smooth);
  }, [open, smooth]);

  const press = (at: number) => {
    pressed.current = at !== open;
    onChange({ part: at === open ? undefined : view.parts[at]?.code, edit: undefined });
  };
  const close = () => {
    const code = view.parts[open]?.code;
    onChange({ part: undefined, edit: undefined });
    if (code !== undefined) {
      root.current?.querySelector<HTMLElement>(`[data-plate="${CSS.escape(code)}"]`)?.focus({
        preventScroll: true,
      });
    }
  };
  const pick = (id: string) => {
    rememberStory(id);
    onChange({ story: id, edit: undefined });
  };

  // On the phone the open part unfolds under its own row of two; else under all of them.
  const columns = size === "phone" ? 2 : 4;
  const after = size === "phone" ? open - (open % 2) + 1 : view.parts.length - 1;
  const opened = view.parts[open];
  return (
    <div ref={root} className="rb-rules">
      <h2 className="sr-only">The rules</h2>
      {view.stories.length > 0 && (
        <div className="rb-tools">
          <div role="group" aria-label="The formula" className="rb-switch">
            <button
              type="button"
              aria-pressed={story === undefined}
              onClick={() => {
                onChange({ story: undefined, edit: undefined });
              }}
            >
              In words
            </button>
            <button
              type="button"
              aria-pressed={story !== undefined}
              onClick={() => {
                if (story !== undefined) return;
                const last = lastStory();
                const known = view.stories.some((s) => s.id === last) ? last : view.latest;
                onChange({ story: known, edit: undefined });
              }}
            >
              With a story
            </button>
          </div>
          {story !== undefined && (
            <ChooseStory
              stories={view.stories}
              story={story}
              phone={size === "phone"}
              onPick={pick}
            />
          )}
        </div>
      )}
      <Formula view={view} story={story} />
      {story !== undefined && <Result story={story} />}
      <div className="rb-plates">
        {view.parts.map((part, i) => {
          const value = story?.parts[i];
          return [
            <button
              key={part.id}
              type="button"
              data-plate={part.code}
              aria-expanded={i === open}
              className="rb-plate"
              style={{ "--rb-i": i } as CSSProperties}
              onClick={() => {
                press(i);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape" && open >= 0) close();
              }}
            >
              <span className="rb-plate-words">
                <strong data-part={i}>{part.name}</strong> <small>{part.range}</small>
              </span>{" "}
              {value !== undefined && (
                <span key={story?.id} className="rb-plate-value">
                  <b>{value.value}</b>
                  {value.place !== "" && <small> {value.place}</small>}
                </span>
              )}
              <Icon name={i === open ? "chevron-up" : "chevron-down"} />
            </button>,
            opened !== undefined && i === Math.min(after, view.parts.length - 1) && (
              <Part
                key="part"
                ref={panel}
                part={opened}
                gave={story === undefined ? undefined : gaveOf(story, open)}
                at={open % columns}
                of={columns}
                editing={editing}
                onClose={close}
              />
            ),
          ];
        })}
      </div>
      <div className="rb-sentences">
        {view.rules.map((rule) => (
          <p key={rule}>{rule}</p>
        ))}
      </div>
    </div>
  );
}

const gaveOf = (story: Story, at: number) => ({
  title: story.title,
  line: story.parts[at]?.line ?? "",
});

/** A drawing for the eyes, with one sentence for a screen reader. */
export function Formula({
  view,
  story,
}: {
  view: Pick<RubricView, "formula">;
  story: Story | undefined;
}) {
  const said = story?.said ?? view.formula.said;
  if (view.formula.form === "line") {
    return (
      <>
        <p className="sr-only">{said}</p>
        <p
          key={story?.id ?? "words"}
          aria-hidden="true"
          className={cx("rb-one-line rb-swap", story !== undefined && "rb-numbers")}
        >
          {story?.line ?? view.formula.line}
        </p>
      </>
    );
  }
  const f = story?.fraction;
  // The words fly in from the plates; which one is the Top is as in the story rated last.
  const term = (key: string, text: string, i: number) => (
    <span
      key={`${key}-${story?.id ?? "words"}`}
      data-term={key}
      className="rb-term"
      style={{ "--rb-i": i } as CSSProperties}
    >
      {text}
    </span>
  );
  return (
    <>
      <p className="sr-only">{said}</p>
      <div aria-hidden="true" className={cx("rb-formula", f !== undefined && "rb-numbers")}>
        <span className="rb-formula-start rb-sign">Score =</span>
        <span className="rb-yield">
          <span className="rb-top-line">
            <i className="rb-sign">5 × </i>
            {term("Top", f?.top ?? "Top", 0)}
            <i className="rb-sign"> + 2 × </i>
            {term("Mid", f?.mid ?? "Mid", 1)}
            <i className="rb-sign"> + </i>
            {term("Low", f?.low ?? "Low", 2)}
          </span>
          <span className="rb-rule rb-sign" />
          <span className="rb-four rb-sign">4</span>
          <svg viewBox="0 0 520 16" preserveAspectRatio="none" className="rb-brace rb-sign">
            <path
              vectorEffect="non-scaling-stroke"
              d="M2 2q0 7 10 7H250q10 0 10 6q0-6 10-6H508q10 0 10-7"
            />
          </svg>
          <small className="rb-sign">Yield{f !== undefined && ` ${f.yield}`}</small>
        </span>
        <span className="rb-formula-end">
          <i className="rb-sign">{f?.minus === true ? "− " : "+ "}</i>
          {term("Craft", f?.craft ?? view.formula.line.replace(/^.*\+ /, ""), 3)}
        </span>
      </div>
    </>
  );
}

/** What the formula came to, how it became the score, and whether it was worth it. */
function Result({ story }: { story: Story }) {
  return (
    <p key={story.id} className="rb-result rb-swap">
      <span>
        <b>={story.sum !== "" && ` ${story.sum}`}</b>
        {story.how !== "" && <>, {story.how}</>}
      </span>{" "}
      <span className="rb-chip">
        <ScoreChip score={story.score} />
      </span>{" "}
      {story.worthIt !== "" && <span>{story.worthIt}</span>}
    </p>
  );
}
