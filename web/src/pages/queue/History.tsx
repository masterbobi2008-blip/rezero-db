import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Schemas } from "../../api/client";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { formatWhole } from "../../format/format";
import { VolumeCover } from "../volumes/parts";

type Book = Schemas["QueueBook"];
type Read = Schemas["QueueRead"];

/** How many books one plank holds before the shelf goes on under it. */
const onAPlank = { wide: 12, phone: 6 };

/** What is read, as books on a small shelf (picks 6B); a pressed one shows its items. */
export function History({ history, phone }: { history: Schemas["QueueHistory"]; phone: boolean }) {
  const [open, setOpen] = useState<string>();
  const per = phone ? onAPlank.phone : onAPlank.wide;
  const planks: Book[][] = [];
  history.books.forEach((book, i) => {
    if (i % per === 0) planks.push([]);
    planks.at(-1)?.push(book);
  });
  return (
    <section aria-labelledby="rq-read" className="rq-read">
      <div className="rq-read-head">
        <h2 id="rq-read">Read so far</h2>
        <span className="rq-note">{history.note}</span>
      </div>
      {planks.map((books) => {
        const opened = books.find((b) => b.name === open);
        return (
          <div key={books[0]?.name}>
            <ul className="rq-shelf">
              {books.map((book) => (
                <li key={book.name}>
                  <button
                    type="button"
                    aria-expanded={book.name === open}
                    aria-controls="rq-read-items"
                    aria-label={`${book.name}, ${book.note}`}
                    onClick={() => {
                      setOpen((o) => (o === book.name ? undefined : book.name));
                    }}
                  >
                    <VolumeCover
                      volume={book.volume ?? 1}
                      state={book.volume === undefined ? "ahead" : "finished"}
                      cover={book.cover ?? { shown: false }}
                    />
                    <span aria-hidden="true" className="rq-shelf-label">
                      <span className="rq-strong">
                        {book.volume === undefined ? book.name : formatWhole(book.volume)}
                      </span>{" "}
                      <span>{book.note}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {opened !== undefined && (
              <ul id="rq-read-items" aria-label={opened.name} className="rq-read-items">
                {opened.items.map((item) => (
                  <ReadItem key={item.id} item={item} />
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}

function ReadItem({ item }: { item: Read }) {
  const name = (
    <span className="rq-read-name">
      {item.name}
      {item.word !== undefined && <span className="rq-note"> · {item.word}</span>}
    </span>
  );
  return (
    <li>
      <Icon name={item.word === undefined ? "check" : "minus"} size={16} />
      {item.work !== undefined ? (
        <Link to="/side-content/$id" params={{ id: item.work }}>
          {name}
        </Link>
      ) : item.volume !== undefined ? (
        <Link to="/volumes/$number" params={{ number: String(item.volume) }}>
          {name}
        </Link>
      ) : (
        <span className="rq-read-plain">{name}</span>
      )}
      {item.score !== undefined && <ScoreChip score={item.score} size="compact" />}
    </li>
  );
}
