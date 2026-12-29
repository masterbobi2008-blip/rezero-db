import { useRef, type KeyboardEvent } from "react";
import { SearchField } from "../../components/SearchField";
import { Announce } from "../side-content/Announce";
import { find, wordsOf, type GuideTopic, type Piece } from "./find";

/** What was found, underlined. */
export function Pieces({ pieces }: { pieces: readonly Piece[] }) {
  return pieces.map((piece, i) =>
    piece.found ? (
      <mark key={i} className="gd-found">
        {piece.text}
      </mark>
    ) : (
      piece.text
    ),
  );
}

/**
 * The search and the list of topics (1C, 3C): at the side of the page, on the phone in the sheet.
 * While something is typed, only the list changes. The arrows go from the field through the
 * results and back; Escape clears the field.
 */
export function Topics({
  topics,
  current,
  typed,
  onTyped,
  onChoose,
}: {
  topics: readonly GuideTopic[];
  current: string;
  typed: string;
  onTyped: (typed: string) => void;
  onChoose: (id: string, words?: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const words = wordsOf(typed);
  const results = find(topics, typed);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const stops = [...(root.current?.querySelectorAll<HTMLElement>("input, a") ?? [])];
    const next = stops[stops.indexOf(e.target as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)];
    if (next === undefined) return;
    e.preventDefault();
    next.focus();
  };
  const link = (id: string, found?: string) => ({
    href: `#${id}`,
    onClick: (e: { preventDefault: () => void; ctrlKey: boolean; metaKey: boolean }) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      onChoose(id, found);
    },
  });
  const said =
    words === ""
      ? ""
      : results.length === 0
        ? `Nothing about “${typed.trim()}” here.`
        : results.length === 1
          ? "1 topic found"
          : `${results.length} topics found`;
  return (
    <div ref={root} className="gd-topics-in" onKeyDown={onKeyDown}>
      <SearchField
        label="Search the topics"
        hideLabel
        placeholder="Search the topics"
        value={typed}
        onChange={onTyped}
      />
      <Announce text={said} />
      <nav aria-label="Topics" className="gd-nav">
        {words === "" ? (
          <ul className="gd-list">
            {topics.map((topic) => (
              <li key={topic.id}>
                <a {...link(topic.id)} aria-current={topic.id === current ? "true" : undefined}>
                  {topic.name}
                </a>
              </li>
            ))}
          </ul>
        ) : results.length === 0 ? (
          <p className="gd-nothing">{said}</p>
        ) : (
          <ul className="gd-results">
            {results.map((result) => (
              <li key={result.id}>
                <a {...link(result.id, words)}>
                  <b>
                    <Pieces pieces={result.name} />
                  </b>{" "}
                  <span>
                    <Pieces pieces={result.sentence} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </div>
  );
}
