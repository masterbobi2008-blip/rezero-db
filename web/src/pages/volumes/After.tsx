import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Popover } from "react-aria-components/Popover";
import type { Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon, type IconName } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { SearchField } from "../../components/SearchField";
import { formatWhole } from "../../format/format";
import type { MotionLevel } from "../../shell/prefs";
import { Sheet } from "../log/Sheet";
import { searchWords } from "../side-content/filter";
import { Flip } from "../side-content/Flip";
import { Change } from "../story/parts";

type After = Schemas["VolumeAfter"];
type Item = Schemas["VolumeAfterItem"];
type Addable = Schemas["VolumeAddable"];

/** The search shows this many at a time (the picks). */
const shownAtOnce = 4;

export interface AfterProps {
  volume: number;
  stories: After;
  addable: readonly Addable[];
  offline: boolean;
  phone: boolean;
  motion: MotionLevel;
  /** Sends the move and shows its answer; true when the story moved. */
  onMove: (story: string, from: number | null, to: number | null) => Promise<boolean>;
}

/**
 * Everything after the volume on one line of time (picks 7B): finished, being read, then what the
 * queue has. ⋮ moves a story (10A), and Add a story opens a search in its place.
 */
export function AfterVolume(props: AfterProps) {
  const { volume, stories, addable, offline, phone, motion, onMove } = props;
  const { items } = stories;
  const [menu, setMenu] = useState<{ id: string; moving: boolean }>();
  const [adding, setAdding] = useState(false);
  /** The story whose move is on its way. */
  const [busy, setBusy] = useState<string>();
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const focusNext = useRef<string>(undefined);

  // After a move the focus goes to the next story's ⋮ (or the way to add one, or the heading).
  const signature = items.map((it) => it.id).join("|");
  useEffect(() => {
    const id = focusNext.current;
    if (id === undefined) return;
    focusNext.current = undefined;
    const timer = window.setTimeout(() => {
      const next =
        list.current?.querySelector<HTMLElement>(`[data-more="${id}"]`) ??
        list.current?.querySelector<HTMLElement>(".vl-add button") ??
        document.getElementById("vl-after");
      next?.focus({ preventScroll: true });
    }, 60);
    return () => {
      window.clearTimeout(timer);
    };
  }, [signature]);

  const move = async (item: { id: string }, from: number | null, to: number | null) => {
    const at = items.findIndex((it) => it.id === item.id);
    const next = at < 0 ? item.id : (items[at + 1] ?? items[at - 1])?.id;
    setMenu(undefined);
    setAdding(false);
    setBusy(item.id);
    focusNext.current = next ?? "";
    const moved = await onMove(item.id, from, to);
    if (!moved) focusNext.current = undefined;
    setBusy(undefined);
  };

  const opened = items.find((it) => it.id === menu?.id);
  const closeMenu = () => {
    setMenu(undefined);
  };
  const body = opened !== undefined && (
    <StoryMenu
      item={opened}
      moving={menu?.moving === true}
      offline={offline}
      phone={phone}
      onMoving={() => {
        setMenu({ id: opened.id, moving: true });
      }}
      onMove={(to) => void move(opened, volume, to)}
    />
  );
  const adder = (
    <Adder
      volume={volume}
      addable={addable}
      onAdd={(story) => void move(story, story.at ?? null, volume)}
    />
  );

  return (
    <section aria-labelledby="vl-after" className="vl-part">
      <div className="vl-part-head">
        <h2 id="vl-after" tabIndex={-1}>
          {stories.title}
        </h2>
        {stories.note !== "" && <span className="vl-note">{stories.note}</span>}
      </div>
      <div ref={list}>
        {items.length === 0 ? (
          <p className="vl-none">No side stories after it.</p>
        ) : (
          <Flip signature={signature} motion={motion} className="vl-flip">
            <ul className="vl-time">
              {items.map((item) => (
                <li
                  key={item.id}
                  data-flip={item.id}
                  data-kind={item.kind}
                  className={cx(busy === item.id && "vl-busy")}
                >
                  <AfterItem item={item} />
                  {item.score !== undefined && <ScoreChip score={item.score} size="compact" />}
                  <button
                    type="button"
                    data-more={item.id}
                    aria-label={`More for ${item.title}`}
                    aria-haspopup="dialog"
                    aria-expanded={menu?.id === item.id}
                    className="vl-more"
                    onClick={(e) => {
                      trigger.current = e.currentTarget;
                      setMenu((m) =>
                        m?.id === item.id ? undefined : { id: item.id, moving: false },
                      );
                    }}
                  >
                    <Icon name="more" />
                  </button>
                </li>
              ))}
            </ul>
          </Flip>
        )}
        {stories.canAdd &&
          (adding && !phone ? (
            <div
              className="vl-adder"
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                e.stopPropagation();
                setAdding(false);
                window.setTimeout(() => {
                  list.current?.querySelector<HTMLElement>(".vl-add button")?.focus();
                }, 0);
              }}
            >
              {adder}
              <Button
                variant="quiet"
                onPress={() => {
                  setAdding(false);
                  window.setTimeout(() => {
                    list.current?.querySelector<HTMLElement>(".vl-add button")?.focus();
                  }, 0);
                }}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <div className="vl-add">
              <Change
                offline={offline}
                reason="You can add a story when you’re back online"
                variant="quiet"
                icon="plus"
                onPress={() => {
                  setAdding(true);
                }}
              >
                Add a story
              </Change>
            </div>
          ))}
      </div>

      {phone ? (
        <>
          <Sheet
            isOpen={opened !== undefined}
            onOpenChange={(o) => {
              if (!o) closeMenu();
            }}
            title={opened?.title ?? ""}
            short
            className="sl-sheet"
            closeLabel="Close the sheet"
          >
            {body}
          </Sheet>
          <Sheet
            isOpen={adding}
            onOpenChange={setAdding}
            title={`Add a story after Volume ${formatWhole(volume)}`}
            short
            className="sl-sheet"
            closeLabel="Close the sheet"
          >
            <div className="sl-sheet-body">{adder}</div>
          </Sheet>
        </>
      ) : (
        <Popover
          isOpen={opened !== undefined}
          onOpenChange={(o) => {
            if (!o) closeMenu();
          }}
          triggerRef={trigger}
          placement="bottom end"
          offset={4}
          className="lg-popover vl-popover"
        >
          <Dialog
            aria-label={opened === undefined ? undefined : `More for ${opened.title}`}
            className="outline-none"
          >
            {body}
          </Dialog>
        </Popover>
      )}
    </section>
  );
}

/** A story's name with what became of it; one link. Something typed by hand has no page. */
function AfterItem({ item }: { item: Item }) {
  const words = (
    <>
      <span className="vl-item-name">{item.title}</span>
      <span className="vl-item-line">
        <span className={cx(item.kind === "reading" && "vl-now")}>{item.word}</span>
        {item.line !== "" && ` · ${item.line}`}
      </span>
    </>
  );
  return item.story ? (
    <Link to="/side-content/$id" params={{ id: item.id }} className="vl-item">
      {words}
    </Link>
  ) : (
    <span className="vl-item">{words}</span>
  );
}

function StoryMenu({
  item,
  moving,
  offline,
  phone,
  onMoving,
  onMove,
}: {
  item: Item;
  moving: boolean;
  offline: boolean;
  phone: boolean;
  onMoving: () => void;
  onMove: (to: number | null) => void;
}) {
  const navigate = useNavigate();
  if (moving) {
    return (
      <div className="vl-move">
        <p className="vl-strong" id="vl-move-title">
          Move {phone ? "it" : item.title} after volume…
        </p>
        <Tiles item={item} onMove={onMove} />
        {item.canMoveToNone && (
          <Button
            variant="quiet"
            onPress={() => {
              onMove(null);
            }}
          >
            No volume
          </Button>
        )}
      </div>
    );
  }
  return (
    <ul className="vl-menu">
      {item.story && (
        <>
          <li>
            <MenuButton
              icon="sort"
              off={offline}
              why={offline ? "when you’re back online" : undefined}
              onPress={onMoving}
              autoFocus
            >
              Move
            </MenuButton>
          </li>
          <li>
            <MenuButton
              icon="reading"
              onPress={() => void navigate({ to: "/side-content/$id", params: { id: item.id } })}
            >
              Open story
            </MenuButton>
          </li>
        </>
      )}
      {item.inQueue && (
        <li>
          <MenuButton icon="queue" off why="comes later" autoFocus={!item.story}>
            Open the queue
          </MenuButton>
        </li>
      )}
      {!item.story && !item.inQueue && (
        <li className="vl-note vl-menu-none">Typed by hand, so it has no page.</li>
      )}
    </ul>
  );
}

function MenuButton({
  icon,
  off = false,
  why,
  onPress,
  autoFocus,
  children,
}: {
  icon: IconName;
  off?: boolean;
  why?: string;
  onPress?: () => void;
  autoFocus?: boolean;
  children: string;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // The menu has just opened from its button: the first choice takes the focus.
  useEffect(() => {
    if (autoFocus === true) button.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  return (
    <button
      ref={button}
      type="button"
      aria-disabled={off ? "true" : undefined}
      className={cx("vl-menu-item", off && "vl-off")}
      onClick={off ? undefined : onPress}
    >
      <Icon name={icon} />
      <span>{children}</span>
      {why !== undefined && <span className="vl-why">{why}</span>}
    </button>
  );
}

/** The volumes it can go after, as numbers; the one it is after now has a cyan outline. */
function Tiles({ item, onMove }: { item: Item; onMove: (to: number) => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div role="group" aria-labelledby="vl-move-title" className="vl-tiles">
      {item.moveTo.map((n, i) => {
        const here = n === item.at;
        return (
          <button
            key={n}
            ref={i === 0 ? first : undefined}
            type="button"
            aria-label={`After Volume ${formatWhole(n)}${here ? ", where it is now" : ""}`}
            aria-disabled={here ? "true" : undefined}
            className={cx("vl-number", here && "vl-number-here")}
            onClick={
              here
                ? undefined
                : () => {
                    onMove(n);
                  }
            }
          >
            {formatWhole(n)}
          </button>
        );
      })}
    </div>
  );
}

/** The search over his own stories, each with where it is now. */
function Adder({
  volume,
  addable,
  onAdd,
}: {
  volume: number;
  addable: readonly Addable[];
  onAdd: (story: Addable) => void;
}) {
  const [text, setText] = useState("");
  const words = searchWords(text);
  const found = addable.filter((s) => words.every((w) => s.search.includes(w)));
  const shown = found.slice(0, shownAtOnce);
  return (
    <div className="vl-search">
      <SearchField
        label="Search your stories"
        hideLabel
        autoFocus
        placeholder="Search your stories"
        value={text}
        onChange={setText}
      />
      {shown.length > 0 ? (
        <ul aria-label={`Stories to add after Volume ${formatWhole(volume)}`}>
          {shown.map((story) => (
            <li key={story.id}>
              <span className="vl-found">
                <span className="vl-item-name">{story.title}</span>
                <span className="vl-note">{story.place}</span>
              </span>
              <Button
                variant="quiet"
                aria-label={`Add ${story.title}`}
                onPress={() => {
                  onAdd(story);
                }}
              >
                Add
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="vl-note vl-no-match">
          {text === ""
            ? "Every story is after this volume already."
            : `No story matches "${text}".`}
        </p>
      )}
      {/* Said once the typing stops being a surprise: how many are left. */}
      <p role="status" className="sr-only">
        {text === "" ? "" : `${formatWhole(found.length)} found`}
      </p>
    </div>
  );
}
