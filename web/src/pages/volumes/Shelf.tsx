import { Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { formatWhole } from "../../format/format";
import type { MotionLevel } from "../../shell/prefs";
import { Book } from "./parts";
import { rememberShelf, takeShelf } from "./visit";

type Arc = Schemas["VolumeShelfArc"];

/** Where the volume he is at stands on a shelf that scrolls: 60% along (the picks). */
const openAt = 0.6;

/**
 * The long shelf: every volume out in English on one plank, by arc. A finished one is a book, the
 * next a plain book that leans, one not reached only its number. The open volume is pulled up.
 * It scrolls sideways where it is wider than the screen; the plank stays still.
 */
export function Shelf({
  arcs,
  at,
  open,
  motion,
  onLeave,
}: {
  arcs: readonly Arc[];
  /** The volume the shelf opens at. */
  at: number;
  /** The volume whose page this is; unset on the overview. */
  open?: number;
  motion: MotionLevel;
  onLeave?: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const placed = useRef(false);

  // The shelf keeps the height it had on the page before, and grows or shrinks from its foot.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null) return;
    const now = el.offsetHeight;
    const was = takeShelf();
    if (
      motion === "full" &&
      was > 0 &&
      now > 0 &&
      was !== now &&
      typeof el.animate === "function"
    ) {
      el.animate(
        { transform: [`scale(${String(was / now)})`, "scale(1)"] },
        { duration: 420, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
    return () => {
      rememberShelf(now);
    };
    // Only on arriving: later the shelf keeps its size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = scroller.current;
    const book = el?.querySelector<HTMLElement>(`[data-volume="${String(at)}"]`);
    if (el == null || book == null || typeof el.scrollTo !== "function") return;
    const middle = book.offsetLeft + book.offsetWidth / 2;
    el.scrollTo({
      left: middle - el.clientWidth * openAt,
      behavior: placed.current && motion === "full" ? "smooth" : "auto",
    });
    placed.current = true;
  }, [at, motion]);

  return (
    <nav aria-label="The shelf" className={cx("vl-shelf", open !== undefined && "vl-shelf-one")}>
      <div ref={scroller} className="vl-scroll">
        <div className="vl-arcs">
          {arcs.map((arc) => (
            <ul key={arc.number} className="vl-arc" aria-label={arc.label}>
              {arc.books.map((book) => {
                const isOpen = book.number === open;
                return (
                  <li key={book.number}>
                    <Link
                      to="/volumes/$number"
                      params={{ number: String(book.number) }}
                      // From book to book the address step is replaced, so Back is the overview.
                      replace={open !== undefined}
                      state={open === undefined ? { fromVolumes: true } : true}
                      resetScroll={open === undefined}
                      onClick={onLeave}
                      data-volume={book.number}
                      data-state={book.state}
                      aria-label={book.label}
                      aria-current={isOpen ? "page" : undefined}
                      className="vl-book"
                      style={{ "--vl-tall": book.height, "--vl-n": book.number } as CSSProperties}
                    >
                      {book.state === "ahead" ? (
                        <span className="vl-tile">{formatWhole(book.number)}</span>
                      ) : (
                        <Book volume={book.number} state={book.state} image={book.image} />
                      )}
                    </Link>
                  </li>
                );
              })}
              {open === undefined && (
                <li aria-hidden="true" className="vl-arc-label">
                  {arc.label}
                </li>
              )}
            </ul>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="vl-plank" />
      {open === undefined && (
        <div aria-hidden="true" className="vl-along">
          {arcs.map((arc) => (
            <span
              key={arc.number}
              style={{ "--books": arc.books.length, "--fill": arc.position } as CSSProperties}
            >
              <span />
            </span>
          ))}
        </div>
      )}
    </nav>
  );
}

/** The shelf before the answer has come: six books on the real plank. */
export function ShelfSkeleton() {
  return (
    <div aria-hidden="true" className="vl-shelf">
      <div className="vl-scroll">
        <div className="vl-arcs vl-shelf-loading">
          {["88", "93", "96", "90", "98", "100"].map((tall) => (
            <span key={tall} className="vl-book" style={{ "--vl-tall": tall } as CSSProperties}>
              <span className="vl-spine vl-spine-loading" />
            </span>
          ))}
        </div>
      </div>
      <div className="vl-plank" />
    </div>
  );
}
