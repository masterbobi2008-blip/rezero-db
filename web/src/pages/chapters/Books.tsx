import { useState } from "react";
import { Icon } from "../../components/icons";
import { SearchField } from "../../components/SearchField";
import { searchWords } from "../side-content/filter";
import type { Book } from "./model";

/** More books than this get a search field on top. */
const searchFrom = 8;

/** The prepared books a story's parts can come from (picks 6C), the one that matches it first. */
export function Books({
  books,
  used,
  onPick,
}: {
  books: readonly Book[];
  /** The book whose parts are on the page. */
  used: string | undefined;
  onPick: (book: Book) => void;
}) {
  const [text, setText] = useState("");
  const words = searchWords(text);
  const shown = books.filter((b) => {
    const name = searchWords(b.name).join(" ");
    return words.every((w) => name.includes(w));
  });
  const searching = books.length > searchFrom;
  return (
    <div>
      {searching && (
        <SearchField
          label="Search the books"
          hideLabel
          autoFocus
          placeholder="Search the books"
          value={text}
          onChange={setText}
        />
      )}
      <ul className="ch-books" aria-label="Books">
        {shown.map((book, i) => (
          <li key={book.id}>
            <button
              type="button"
              className="ch-book"
              autoFocus={!searching && i === 0}
              aria-current={book.id === used ? "true" : undefined}
              onClick={() => {
                onPick(book);
              }}
            >
              <span>
                <span className="ch-strong">{book.name}</span>
                <span className="ch-muted">
                  {book.words}
                  {book.matches && " · matches this story"}
                </span>
              </span>
              {book.id === used && <Icon name="check" />}
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="ch-muted ch-books-none">No book with that name.</p>}
    </div>
  );
}
