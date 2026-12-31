import { Link } from "@tanstack/react-router";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { RubricVersionView } from "../../../api/calls";
import type { Schemas } from "../../../api/client";
import { cx } from "../../../components/cx";
import { Icon } from "../../../components/icons";
import { IconButton } from "../../../components/IconButton";
import { ScoreChip } from "../../../components/ScoreChip";
import { glideTo } from "../../journey/glide";
import { Sheet } from "../../log/Sheet";
import { Change as ChangeButton } from "../../story/parts";
import type { Size } from "../RubricPage";
import type { Change, VersionSearch, Way } from "./address";

type Story = Schemas["RubricChange"];
type Words = Schemas["RubricVersionWords"];

/** How many of a group show before "Show all". */
const firstTen = 10;

/** A score of a version that isn't Current: an outline, never a filled chip. */
export function Outlined({ children }: { children: string }) {
  return <span className="vs-outlined">{children}</span>;
}

/** What the version did to the scores: the three buttons with their lists (1C, 2C), or a card per
 * story while there are few (4C); an opened story stands beside them (3B). */
export function Changes({
  view,
  search,
  size,
  offline,
  smooth,
  onChange,
  onRate,
}: {
  view: RubricVersionView;
  search: VersionSearch;
  size: Size;
  offline: boolean;
  smooth: boolean;
  onChange: Change;
  onRate: (story: string) => void;
}) {
  const { words, next } = view;
  const draft = view.card.status === "draft";
  const asked = view.groups.find((g) => g.way === search.show);
  const way = asked !== undefined && asked.stories.length > 0 ? asked.way : view.first;
  const group = view.groups.find((g) => g.way === way);
  const cards = view.shape === "cards";
  const stories = cards ? view.cards : (group?.stories ?? []);
  const at = stories.findIndex((s) => s.id === search.story);
  const open = stories[at];
  const [all, setAll] = useState(at >= firstTen);
  // Once another group was chosen, its rows come in from the start, not after the page.
  const [turned, setTurned] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const shown = cards || all ? stories : stories.slice(0, firstTen);
  const laptop = size === "laptop";

  const focusOn = (id: string) => {
    requestAnimationFrame(() => {
      root.current?.querySelector<HTMLElement>(`[data-story="${id}"]`)?.focus();
    });
  };
  const close = () => {
    if (open === undefined) return;
    onChange({ story: undefined });
    focusOn(open.id);
  };
  const press = (id: string) => {
    if (open?.id === id) close();
    else onChange({ story: id }, open === undefined);
  };
  const pick = (to: Way) => {
    if (to === way) return;
    setAll(false);
    setTurned((n) => n + 1);
    onChange({ show: to === view.first ? undefined : to, story: undefined });
  };
  // Up and down walk through the stories; beside the open panel they change the story in it.
  const walk = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape" && open !== undefined) {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const from = shown.findIndex((s) => s.id === (e.target as HTMLElement).dataset.story);
    const to = from < 0 ? undefined : shown[e.key === "ArrowDown" ? from + 1 : from - 1];
    if (to === undefined) return;
    e.preventDefault();
    if (laptop && open !== undefined) onChange({ story: to.id });
    focusOn(to.id);
  };

  const rate = (label: string, variant: "primary" | "secondary") =>
    next !== undefined && (
      <ChangeButton
        offline={offline}
        reason="You can rate when you’re back online"
        variant={variant}
        onPress={() => {
          onRate(next.id);
        }}
      >
        {label}
      </ChangeButton>
    );

  if (view.shape === "empty") {
    return (
      <>
        <div className="vs-empty">
          <h2>{words.empty}</h2>
          <p>{words.invite}</p>
          {rate("Rate a story", "primary")}
        </div>
      </>
    );
  }

  const list = cards ? (
    <div className="vs-cards">
      {stories.map((s, i) => (
        <button
          key={s.id}
          type="button"
          data-story={s.id}
          aria-expanded={s.id === open?.id}
          className="vs-card"
          style={{ "--vs-i": i } as CSSProperties}
          onClick={() => {
            press(s.id);
          }}
        >
          <strong>{s.title}</strong>
          <span className="vs-card-line">
            {" "}
            {words.mine} <Outlined>{s.mine}</Outlined>
          </span>
          <span className="vs-card-line">
            {" "}
            {words.today} <Filled story={s} />
          </span>
          <span className="vs-card-line">
            {" "}
            Shift <Shift story={s} />
          </span>
        </button>
      ))}
    </div>
  ) : (
    <>
      {size === "phone" ? (
        <p className="soft-shade vs-key">{words.key}</p>
      ) : (
        <div aria-hidden="true" className="vs-columns">
          <span />
          <span>{words.older}</span>
          <span />
          <span>{words.newer}</span>
          <span>Shift</span>
        </div>
      )}
      <div key={way} className={cx("vs-rows", turned > 0 && "vs-turned")}>
        {shown.map((s, i) => (
          <Row
            key={s.id}
            story={s}
            words={words}
            draft={draft}
            open={s.id === open?.id}
            at={i}
            onPress={() => {
              press(s.id);
            }}
          />
        ))}
      </div>
      {shown.length < stories.length && (
        <button
          type="button"
          className="vs-all"
          onClick={() => {
            const first = stories[firstTen];
            setAll(true);
            if (first !== undefined) focusOn(first.id);
          }}
        >
          Show all {group?.count}
        </button>
      )}
    </>
  );

  return (
    <div ref={root}>
      <h2 className="sr-only">How the scores changed</h2>
      {cards ? (
        view.rated !== "" && <p className="soft-shade vs-rated">{view.rated}</p>
      ) : (
        <Three view={view} way={way} onPick={pick} />
      )}
      <div
        id="vs-stage"
        className="vs-stage"
        {...(cards ? {} : { role: "tabpanel", "aria-labelledby": `vs-tab-${way ?? "up"}` })}
      >
        <div className={cx("vs-beside", laptop && open !== undefined && "vs-open")}>
          {/* The arrow keys and Escape belong to the buttons in the list. */}
          <div onKeyDown={walk}>{list}</div>
          {laptop && open !== undefined && (
            <Panel title={open.title} onClose={close}>
              <Detail story={open} words={words} />
            </Panel>
          )}
        </div>
        {(next !== undefined || (draft && !cards)) && (
          <div className="vs-rate">
            {rate("Rate next story", "secondary")}
            {!cards && <span>{view.rated}</span>}
          </div>
        )}
      </div>
      {!laptop && <StorySheet story={open} words={words} onClose={close} />}
      {view.without.length > 0 && <Without view={view} smooth={smooth} />}
    </div>
  );
}

const ways: readonly Way[] = ["up", "down", "stayed"];

/** Went up, went down, stayed. They are tabs; one with nobody in it can't be pressed. */
function Three({
  view,
  way,
  onPick,
}: {
  view: RubricVersionView;
  way: Way | undefined;
  onPick: (way: Way) => void;
}) {
  const filled = view.groups.filter((g) => g.stories.length > 0).map((g) => g.way);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const here = filled.findIndex((w) => w === way);
    const to = {
      ArrowLeft: filled[here - 1] ?? filled.at(-1),
      ArrowRight: filled[here + 1] ?? filled[0],
      Home: filled[0],
      End: filled.at(-1),
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onPick(to);
    e.currentTarget.querySelector<HTMLElement>(`#vs-tab-${to}`)?.focus({ preventScroll: true });
  };
  return (
    <div
      role="tablist"
      aria-label="How the scores changed"
      className="vs-three"
      onKeyDown={onKeyDown}
    >
      {ways.map((w, i) => {
        const group = view.groups.find((g) => g.way === w);
        return (
          <button
            key={w}
            type="button"
            role="tab"
            id={`vs-tab-${w}`}
            aria-controls="vs-stage"
            aria-selected={w === way}
            tabIndex={w === way ? 0 : -1}
            disabled={!filled.includes(w)}
            style={{ "--vs-i": i } as CSSProperties}
            onClick={() => {
              onPick(w);
            }}
          >
            <b>{group?.count}</b> <span>{group?.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The Current score: the one filled shape. Its band is said where the story opens. */
function Filled({ story }: { story: Story }) {
  return (
    <span className="vs-filled">
      <span aria-hidden="true">
        <ScoreChip score={story.score} hint={false} />
      </span>
      <span className="sr-only">{story.score.shown}</span>
    </span>
  );
}

function Shift({ story }: { story: Story }) {
  return (
    <b className="vs-shift">
      <span aria-hidden="true">{story.shift}</span>
      <span className="sr-only">{story.said}</span>
    </b>
  );
}

/** One story: the older score, an arrow, the newer one, the Shift. The outlined one is this
 * version's, wherever it stands. */
function Row({
  story,
  words,
  draft,
  open,
  at,
  onPress,
}: {
  story: Story;
  words: Words;
  draft: boolean;
  open: boolean;
  at: number;
  onPress: () => void;
}) {
  const mine = <Outlined>{story.mine}</Outlined>;
  const now = <Filled story={story} />;
  return (
    <button
      type="button"
      data-story={story.id}
      aria-expanded={open}
      className="vs-row"
      style={{ "--vs-i": at } as CSSProperties}
      onClick={onPress}
    >
      <span className="vs-name">{story.title}</span>
      <span className="vs-older">
        <span className="sr-only">: {words.olderSaid}</span> {draft ? now : mine}
      </span>
      <span aria-hidden="true" className="vs-arrow">
        <Icon name="arrow-right" size={18} />
      </span>
      <span className="vs-newer">
        <span className="sr-only">, {words.newerSaid}</span> {draft ? mine : now}
      </span>
      <span className="sr-only">,</span> <Shift story={story} />
    </button>
  );
}

/** An opened story: both scores, each with its parts as the Story page draws them. */
function Detail({ story, words, sheet }: { story: Story; words: Words; sheet?: boolean }) {
  return (
    <>
      <p className="vs-detail-score">
        {words.mine} <Outlined>{story.mine}</Outlined>
      </p>
      <Bars parts={story.mineParts} />
      <p className="vs-detail-score">
        {/* The band's label would be cut off at the sheet's edge, and a finger can't hover. */}
        {words.today} <ScoreChip score={story.score} hint={sheet !== true} />
      </p>
      <Bars parts={story.nowParts} />
      <p className="vs-detail-shift">
        Shift <Shift story={story} />
      </p>
      <Link to="/side-content/$id" params={{ id: story.id }} className="vs-link">
        Open the story
      </Link>
    </>
  );
}

function Bars({ parts }: { parts: readonly Schemas["RubricGiven"][] }) {
  return (
    <ul className="vs-bars">
      {parts.map((part) => (
        <li key={part.name}>
          <span>{part.name}</span>{" "}
          <span aria-hidden="true" className="vs-plot">
            <i
              className={cx("vs-bar", part.bar.below && "vs-below")}
              style={{ left: `${part.bar.start}%`, width: `${part.bar.length}%` }}
            />
            <i className="vs-zero" />
          </span>{" "}
          <b>{part.value}</b>
        </li>
      ))}
    </ul>
  );
}

function Panel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby="vs-open-name"
      className="vs-panel"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <header>
        <h3 id="vs-open-name">{title}</h3>
        <IconButton icon="close" label={`Close ${title}`} onPress={onClose} />
      </header>
      {children}
    </section>
  );
}

/** The same as a sheet, on the phone and the tablet. It keeps its words while it slides away. */
function StorySheet({
  story,
  words,
  onClose,
}: {
  story: Story | undefined;
  words: Words;
  onClose: () => void;
}) {
  const [shown, setShown] = useState(story);
  if (story !== undefined && story !== shown) setShown(story);
  return (
    <Sheet
      isOpen={story !== undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      title={shown?.title ?? ""}
      closeLabel={`Close ${shown?.title ?? ""}`}
      short
      className="vs-sheet"
    >
      {shown !== undefined && (
        <div className="vs-sheet-in">
          <Detail story={shown} words={words} sheet />
        </div>
      )}
    </Sheet>
  );
}

/** The stories only this version rates: one quiet line that opens. */
function Without({ view, smooth }: { view: RubricVersionView; smooth: boolean }) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (open && list.current !== null) glideTo(list.current, smooth);
  }, [open, smooth]);
  return (
    <div className="vs-without">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span>{view.withoutLine}</span>
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </button>
      {open && (
        <ul ref={list}>
          {view.without.map((s) => (
            <li key={s.id}>
              <Link to="/side-content/$id" params={{ id: s.id }}>
                <span className="vs-name">{s.title}</span> <Outlined>{s.mine}</Outlined>{" "}
                <span className="vs-why">{s.words}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
