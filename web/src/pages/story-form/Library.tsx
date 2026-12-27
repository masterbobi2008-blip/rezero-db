import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "react-aria-components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import type { Suggestion, Values } from "./model";

// The story library on Add entry (phase 39.2, picks 8 and 9): stories offered under the name
// while it is typed, and the mark on every field one of them filled. The server decides what
// may be offered; a story still hidden is answered like one that doesn't exist.

/** How long after the last letter the library is asked. */
const askDelay = 150;
/** The fewest letters worth asking about. */
const fewest = 2;

export type Suggest = (name: string) => Promise<readonly Suggestion[]>;

/** What a picked story filled in, and what the form held before. */
export interface Picked {
  from: Suggestion;
  before: Pick<Values, "name" | "arc" | "pages" | "library">;
}

/** The form's values once a library story is picked. */
export const filledFrom = (from: Suggestion, now: Values): Partial<Values> => ({
  name: from.title,
  arc: from.arc,
  pages: from.pages === "" ? now.pages : from.pages,
  library: from.id,
});

/** Whether a field still holds what the library put there. */
export function isFilled(picked: Picked | undefined, values: Values, field: string): boolean {
  if (picked === undefined) return false;
  const { from } = picked;
  if (field === "name") return values.name === from.title;
  if (field === "arc") return values.arc === from.arc;
  return field === "pages" && from.pages !== "" && values.pages === from.pages;
}

export function LibraryMark() {
  return (
    <span className="sf-lib">
      <Icon name="side-content" size={16} />
      library
    </span>
  );
}

const listId = "sf-library";
const rowId = (id: string) => `sf-library-${id}`;

/** The stories to offer for a name, and the keys that move through them. */
export function useLibrary(suggest: Suggest | undefined, onPick: (from: Suggestion) => void) {
  const [name, setName] = useState("");
  const [found, setFound] = useState<readonly Suggestion[]>([]);
  const [active, setActive] = useState<string>();
  const asked = useRef(0);

  useEffect(() => {
    const now = ++asked.current;
    if (suggest === undefined || name.trim().length < fewest) return;
    const timer = window.setTimeout(() => {
      suggest(name).then(
        (rows) => {
          if (now === asked.current) setFound(rows);
        },
        () => {
          // Nothing to offer: the form works without the library.
          if (now === asked.current) setFound([]);
        },
      );
    }, askDelay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [name, suggest]);

  const close = () => {
    asked.current += 1;
    setName("");
    setFound([]);
    setActive(undefined);
  };
  const pick = (from: Suggestion) => {
    close();
    onPick(from);
  };
  const at = found.findIndex((row) => row.id === active);
  const open = found.length > 0;
  return {
    found,
    active: at === -1 ? undefined : active,
    pick,
    close,
    /** The name as it is typed. */
    typed: (next: string) => {
      setName(next);
      if (next.trim().length < fewest) {
        setFound([]);
        setActive(undefined);
      }
    },
    /** Enter takes a story only after an arrow key chose one. */
    onKeyDown: (event: KeyboardEvent) => {
      if (!open) return;
      const chosen = found[at];
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive(found[Math.min(at + 1, found.length - 1)]?.id);
      } else if (event.key === "ArrowUp" && chosen !== undefined) {
        event.preventDefault();
        setActive(at === 0 ? undefined : found[at - 1]?.id);
      } else if (event.key === "Enter" && chosen !== undefined) {
        event.preventDefault();
        pick(chosen);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    },
    box: open
      ? ({
          "aria-autocomplete": "list",
          "aria-controls": listId,
          "aria-activedescendant": at === -1 ? undefined : rowId(active ?? ""),
        } as const)
      : {},
  };
}

export function LibraryList({
  found,
  active,
  onPick,
}: {
  found: readonly Suggestion[];
  active: string | undefined;
  onPick: (from: Suggestion) => void;
}) {
  useEffect(() => {
    if (active !== undefined) {
      document.getElementById(rowId(active))?.scrollIntoView({ block: "nearest" });
    }
  }, [active]);
  return (
    <div className="sf-library">
      {found.length > 0 && (
        <>
          <p id="sf-library-label" className="sf-library-label">
            <Icon name="side-content" size={16} />
            In your library
          </p>
          {/* The name keeps the focus: the rows are pressed, or walked with the arrow keys. */}
          <ul id={listId} role="listbox" aria-labelledby="sf-library-label" className="sf-sug">
            {found.map((row) => (
              <li
                key={row.id}
                id={rowId(row.id)}
                role="option"
                aria-selected={row.id === active}
                data-focused={row.id === active || undefined}
                className="sf-option sf-library-row"
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  onPick(row);
                }}
              >
                <span className="sf-library-title">{row.title}</span>
                <span className="sf-library-line">
                  {row.line}
                  {row.translation !== undefined && (
                    <span className="sf-translation">{row.translation}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p role="status" className="sr-only">
        {found.length === 0
          ? ""
          : `${found.length} ${found.length === 1 ? "story" : "stories"} in your library`}
      </p>
    </div>
  );
}

/** The line that says where the values came from. Undo gives back what was there. */
export function FilledLine({
  picked,
  named,
  onUndo,
}: {
  picked: Picked;
  /** The name is still the library's. */
  named: boolean;
  onUndo: () => void;
}) {
  return (
    <p className={cx("sf-was", "sf-filled-line")}>
      <Icon name="side-content" size={16} />
      <span>
        {named
          ? "Filled in from your library"
          : `Still linked to “${picked.from.title}” in your library`}
      </span>
      <Button className="sf-undo" onPress={onUndo}>
        Undo
      </Button>
    </p>
  );
}
