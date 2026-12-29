import { useEffect, useId, useRef, useState } from "react";
import { Input } from "react-aria-components/Input";
import { searchForQueue } from "../../api/calls";
import { type Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { controlClass } from "../../components/Field";
import { ScoreChip } from "../../components/ScoreChip";
import { SearchField } from "../../components/SearchField";
import { Announce } from "../side-content/Announce";
import type { Outcome, What } from "./actions";

type Found = Schemas["QueueFound"];
type Suggestion = Schemas["QueueSuggestion"];

/** How long the typing rests before the server is asked. */
const rest = 150;

/** What to send to add a suggestion. */
export function whatOf({ volume, story, library }: Suggestion): What {
  return {
    ...(volume !== undefined && { volume }),
    ...(story !== undefined && { story }),
    ...(library !== undefined && { library }),
  };
}

/**
 * Adding (picks 12B and 13A): one search over your own stories and the library, or something typed
 * by hand. It stands where the new item goes. What can't be offered, a library story not reached
 * yet among it, is simply not found.
 */
export function Adder({
  add,
  onAdd,
  onCancel,
}: {
  /** "Add after Volume 6". */
  add: string;
  onAdd: (what: What) => Promise<Outcome>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ for: string; found: Found }>();
  const [byHand, setByHand] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let left = false;
    const timer = window.setTimeout(
      () => {
        searchForQueue(text)
          .then((answer) => {
            if (!left) setFound({ for: text, found: answer });
          })
          .catch(() => undefined); // the page says when the server can't be reached
      },
      text === "" ? 0 : rest,
    );
    return () => {
      left = true;
      window.clearTimeout(timer);
    };
  }, [text]);

  const send = async (what: What) => {
    if (busy) return undefined;
    setBusy(true);
    const outcome = await onAdd(what);
    setBusy(false);
    return outcome;
  };

  if (byHand !== undefined) {
    return (
      <ByHand
        name={byHand}
        add={add}
        onAdd={(name, pages) => send({ typed: { name, pages } })}
        onBack={() => {
          setByHand(undefined);
        }}
      />
    );
  }

  const lists: { title: string; note?: string; items: Suggestion[] }[] = [
    { title: "Volumes", items: found?.found.volumes ?? [] },
    { title: "Your stories", items: found?.found.stories ?? [] },
    { title: "From the library", note: "also joins your list", items: found?.found.library ?? [] },
  ].filter((list) => list.items.length > 0);
  const none = found !== undefined && lists.length === 0;
  const count = lists.reduce((n, list) => n + list.items.length, 0);
  return (
    <div className={cx("rq-search", busy && "rq-busy")}>
      <SearchField
        label="A story, or a volume's number"
        hideLabel
        autoFocus
        placeholder="A story, or a volume's number"
        value={text}
        onChange={setText}
      />
      {lists.map((list) => (
        <section key={list.title} aria-label={list.title}>
          <h3>
            {list.title}
            {list.note !== undefined && <span className="rq-note">{list.note}</span>}
          </h3>
          <ul>
            {list.items.map((it) => (
              <li key={it.library ?? it.story ?? it.name}>
                <span className="rq-found">
                  <span className="rq-strong">{it.name}</span>
                  <span className="rq-note">{it.line}</span>
                </span>
                {it.score !== undefined && <ScoreChip score={it.score} size="compact" />}
                <Button
                  variant="quiet"
                  aria-label={`Add ${it.name}`}
                  onPress={() => void send(whatOf(it))}
                >
                  Add
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {none && (
        <p className="rq-none">
          {found.for === ""
            ? "Every story you could read is planned."
            : `No match for "${found.for}".`}
        </p>
      )}
      <Announce
        text={
          found === undefined || found.for === ""
            ? ""
            : none
              ? `No match for "${found.for}".`
              : `${String(count)} found`
        }
      />
      <span className="rq-buttons">
        <Button
          variant="quiet"
          onPress={() => {
            setByHand(none ? found.for : "");
          }}
        >
          {none && found.for !== "" ? `Add "${found.for}" by hand` : "Type something by hand"}
        </Button>
        {onCancel !== undefined && (
          <Button variant="quiet" onPress={onCancel}>
            Cancel
          </Button>
        )}
      </span>
    </div>
  );
}

/** Something that is in neither list: its name, and its pages if known. */
function ByHand({
  name: first,
  add,
  onAdd,
  onBack,
}: {
  name: string;
  add: string;
  onAdd: (name: string, pages: string) => Promise<Outcome | undefined>;
  onBack: () => void;
}) {
  const [name, setName] = useState(first);
  const [pages, setPages] = useState("");
  const [problem, setProblem] = useState<string>();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
  }, []);
  const save = async () => {
    if (name.trim() === "") {
      setProblem("Type what it is called.");
      field.current?.focus();
      return;
    }
    const outcome = await onAdd(name, pages);
    if (outcome?.kind === "refused") setProblem(outcome.words);
  };
  return (
    <form
      noValidate
      className="rq-hand"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label htmlFor={`${id}-name`}>
        Name
        <Input
          ref={field}
          id={`${id}-name`}
          autoComplete="off"
          maxLength={200}
          value={name}
          aria-describedby={problem === undefined ? undefined : `${id}-wrong`}
          className={controlClass}
          onChange={(e) => {
            setName(e.target.value);
            setProblem(undefined);
          }}
        />
      </label>
      <label htmlFor={`${id}-pages`}>
        Pages
        <Input
          id={`${id}-pages`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          placeholder="if known"
          value={pages}
          className={controlClass}
          onChange={(e) => {
            setPages(e.target.value);
            setProblem(undefined);
          }}
        />
      </label>
      {problem !== undefined && (
        <p id={`${id}-wrong`} role="alert" className="rq-problem">
          {problem}
        </p>
      )}
      <span className="rq-buttons">
        <Button variant="secondary" type="submit">
          {add}
        </Button>
        <Button variant="quiet" onPress={onBack}>
          Back to search
        </Button>
      </span>
    </form>
  );
}
