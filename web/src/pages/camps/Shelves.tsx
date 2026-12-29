import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import type { CampsView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { ScoreChip } from "../../components/ScoreChip";
import { StatusIcon } from "../../components/StatusIcon";

// The shelves (phase 58, picks 1B, 3B, 4A and 6C): a fixed camp has one of its own, the small ones
// share one. Each camp is one button and says everything on its shelf in its name; the books are
// hidden from screen readers, because the opened camp lists the same stories.

export type Shelf = Schemas["CampShelf"];

export interface ShelvesProps {
  view: CampsView;
  /** The open camp's ID. */
  open: string | undefined;
  onOpen: (id: string) => void;
  /** The first opening of a visit: the planks come, then the books drop onto them. */
  arriving: boolean;
  /** Resting the mouse on a book says its name and score (the laptop only). */
  tips: boolean;
}

export function Shelves({ view, open, onOpen, arriving, tips }: ShelvesProps) {
  const [tip, setTip] = useState<Tip>();
  const over = (e: PointerEvent) => {
    const book = (e.target as HTMLElement).closest<HTMLElement>("[data-story]");
    if (!tips || e.pointerType !== "mouse" || book === null) {
      setTip(undefined);
      return;
    }
    const box = book.getBoundingClientRect();
    const story = view.stories[Number(book.dataset.story)];
    const height = Number(book.dataset.height);
    if (story !== undefined)
      setTip({ story, x: box.left + box.width / 2, y: box.bottom - height - 8 });
  };
  const gone = () => {
    setTip(undefined);
  };
  useEffect(() => {
    if (tip === undefined) return;
    window.addEventListener("scroll", gone, { passive: true });
    return () => {
      window.removeEventListener("scroll", gone);
    };
  }, [tip]);

  const books = (camp: Shelf, delay: number) => (
    <Books camp={camp} stories={view.stories} delay={arriving ? delay : undefined} />
  );
  const { together } = view;
  return (
    <div onPointerOver={over} onPointerLeave={gone}>
      <ul className="cm-list">
        {view.shelves.map((camp, i) => (
          <li key={camp.id} data-flip={camp.id}>
            {camp.opened === undefined ? (
              <div className="cm-shelf">
                <Name camp={camp} />
                <span className="cm-planks cm-empty" style={at(arriving ? i * 50 : undefined)}>
                  No stories yet
                </span>
              </div>
            ) : (
              <button {...button(camp, open, onOpen)} className="cm-shelf">
                <Name camp={camp} />
                {books(camp, i * 50)} <Left camp={camp} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {together !== undefined && (
        <section className="cm-together">
          <div className="nm-group-head">
            <h2>Everything else</h2>
            <span>{together.words}</span>
          </div>
          <ul className="cm-shared">
            {together.shelves.map((camp, i) => (
              <li key={camp.id} data-flip={camp.id}>
                <button {...button(camp, open, onOpen)} className="cm-group">
                  <b>
                    {camp.name}
                    {camp.left?.state === "all_read" && (
                      <StatusIcon status="completed" decorative />
                    )}
                  </b>
                  {books(camp, 250 + i * 120)}
                </button>
              </li>
            ))}
            {/* The plank goes on to the end of the line. */}
            <li aria-hidden="true" className="cm-rest">
              <span className="cm-planks" style={at(arriving ? 250 : undefined)} />
            </li>
          </ul>
        </section>
      )}
      {tip !== undefined && <TipBox key={tip.story.id} {...tip} />}
    </div>
  );
}

const button = (camp: Shelf, open: string | undefined, onOpen: (id: string) => void) => ({
  type: "button" as const,
  "data-camp": camp.id,
  "aria-expanded": open === camp.id,
  "aria-label": camp.label,
  onClick: () => {
    onOpen(camp.id);
  },
});

const at = (delay: number | undefined) =>
  delay === undefined ? undefined : ({ "--cm-at": `${String(delay)}ms` } as CSSProperties);

function Name({ camp }: { camp: Shelf }) {
  return (
    <span className="cm-name">
      <b>{camp.name}</b> <span>{camp.words}</span>
    </span>
  );
}

function Left({ camp }: { camp: Shelf }) {
  const { left } = camp;
  return (
    <span className={cx("cm-left", left?.state === "all_read" && "cm-done")}>
      {left?.state === "all_read" && <StatusIcon status="completed" decorative />}
      {left?.words}
    </span>
  );
}

/** By when the last book has started to drop, in milliseconds. */
const lastDrop = 1100;

/** The books on their planks; the width says how many stand on one. */
function Books({
  camp,
  stories,
  delay,
}: {
  camp: Shelf;
  stories: CampsView["stories"];
  delay: number | undefined;
}) {
  // 12 ms from book to book, and less on a long shelf, so it never lasts longer.
  const first = (delay ?? 0) + 200;
  const step = Math.min(12, (lastDrop - first) / Math.max(1, camp.books.length));
  return (
    <span aria-hidden="true" className="cm-planks" style={at(delay)}>
      {camp.books.map((book, i) => (
        <i
          key={book.story}
          className={cx("cm-book", `cm-${stories[book.story]?.part ?? "to_read"}`)}
          data-story={book.story}
          data-height={book.height}
          style={
            {
              "--cm-tall": `${String(book.height)}px`,
              ...at(delay === undefined ? undefined : first + i * step),
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

interface Tip {
  story: CampsView["stories"][number];
  /** The middle of the book, and just above it, in the window. */
  x: number;
  y: number;
}

/** The name and score of the book under the mouse, kept inside the window. */
function TipBox({ story, x, y }: Tip) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (el === null) return;
    const half = el.offsetWidth / 2;
    const inside = Math.max(half + 8, Math.min(document.documentElement.clientWidth - half - 8, x));
    el.style.left = `${String(inside)}px`;
  }, [x]);
  return (
    <div ref={box} aria-hidden="true" className="cm-tip" style={{ left: x, top: y }}>
      {story.score !== undefined && <ScoreChip score={story.score} size="compact" hint={false} />}
      <span>{story.title}</span>
    </div>
  );
}
