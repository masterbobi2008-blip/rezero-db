import { useEffect, useId, useRef } from "react";
import type { QueueView } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { formatWhole } from "../../format/format";
import { look } from "../volumes/parts";
import { usePlaces } from "./hooks";
import { booksFor, flat, type Item } from "./model";

/**
 * Where an item can go by the book (picks 9C): next, after a volume's last story, or the end, each
 * with the date it would then have. One press moves it.
 */
export function Books({
  view,
  item,
  offline,
  autoFocus = false,
  onPick,
}: {
  view: QueueView;
  item: Item;
  offline: boolean;
  autoFocus?: boolean;
  onPick: (after: string) => void;
}) {
  const places = usePlaces(item.id, view.version, offline);
  const first = useRef<HTMLButtonElement>(null);
  const hint = useId();
  useEffect(() => {
    if (autoFocus) first.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  const books = booksFor(view, item.id);
  const free = books.findIndex((b) => !b.here);
  // A volume read or being read has its spine's colours; one still to come is plain.
  const toCome = new Set(flat(view).map((it) => it.volume));
  return (
    <div>
      <div
        role="group"
        aria-label={`Move ${item.name} to`}
        aria-describedby={hint}
        className="rq-books"
      >
        {books.map((book, i) => {
          const { after, here } = book;
          const date = after === undefined ? undefined : places.get(after);
          return (
            <button
              key={book.key}
              ref={i === free ? first : undefined}
              type="button"
              aria-disabled={here ? "true" : undefined}
              onClick={
                here || after === undefined
                  ? undefined
                  : () => {
                      onPick(after);
                    }
              }
            >
              <span
                aria-hidden="true"
                className={cx(
                  "rq-book",
                  book.volume === undefined && "rq-book-place",
                  book.volume !== undefined && toCome.has(book.volume) && "rq-book-next",
                )}
                style={
                  book.volume === undefined || toCome.has(book.volume)
                    ? undefined
                    : look(book.volume)
                }
              >
                {book.volume === undefined ? (
                  <Icon name={book.key === "next" ? "to-top" : "to-end"} />
                ) : (
                  formatWhole(book.volume)
                )}
              </span>
              <span>{book.label}</span>
              <span className="rq-book-date">{here ? "now" : (date ?? "–")}</span>
            </button>
          );
        })}
      </div>
      <p id={hint} className="rq-note">
        With a volume means after its last story.
      </p>
    </div>
  );
}
