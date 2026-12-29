import { useRef, type CSSProperties } from "react";
import type { RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { ScoreChip } from "../../components/ScoreChip";
import { lastStory, rememberStory, type Change, type RubricSearch } from "./address";
import { ChooseStory } from "./ChooseStory";
import { useFlight } from "./flight";
import type { Editing } from "./Part";
import { Plates } from "./Plates";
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
  const root = useRef<HTMLDivElement>(null);
  useFlight(root, arriving, view, size);

  const pick = (id: string) => {
    rememberStory(id);
    onChange({ story: id, edit: undefined });
  };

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
      <Plates
        parts={view.parts}
        part={search.part}
        phone={size === "phone"}
        smooth={smooth}
        editing={editing}
        valueAt={story === undefined ? undefined : (i) => story.parts[i]}
        valueKey={story?.id}
        gave={story === undefined ? undefined : (i) => gaveOf(story, i)}
        onChange={onChange}
      />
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
