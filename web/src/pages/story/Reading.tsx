import { Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import type { Chapters, Part, Reading, RibbonPiece, SessionEntry } from "./model";
import type { OpenedFor } from "../chapters/visit";
import { Change } from "./parts";

// The Reading tab: how far (the ribbon in pieces, one per chapter), the numbers, the chapters
// with the current one leading, and the sessions as a thread of lights (picks 10 to 14).

/** Whether every chapter's full name fits under its piece; else they all show their number. */
function useNamesFit(el: HTMLElement | null, pieces: readonly RibbonPiece[]) {
  const [fit, setFit] = useState({ names: true, prologue: true });
  useLayoutEffect(() => {
    if (el === null) return;
    const look = () => {
      // Each name is measured in a hidden copy, so showing numbers never hides the answer.
      let names = true;
      let prologue = true;
      for (const piece of el.querySelectorAll<HTMLElement>("[data-piece]")) {
        const full = piece.querySelector<HTMLElement>("[data-measure]");
        if (full === null) continue;
        const fits = full.scrollWidth <= piece.clientWidth + 0.5;
        if (piece.dataset.piece === "prologue") prologue = fits;
        else names = names && fits;
      }
      setFit((was) =>
        was.names === names && was.prologue === prologue ? was : { names, prologue },
      );
    };
    look();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => {
      watch.disconnect();
    };
  }, [el, pieces]);
  return fit;
}

/** The ribbon: each piece as wide as its page count. Decoration: the numbers are written beside it. */
function Pieces({ pieces }: { pieces: readonly RibbonPiece[] }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const fit = useNamesFit(el, pieces);
  const plain = pieces.length === 1;
  return (
    <div ref={setEl} className="st-pieces" aria-hidden="true">
      {pieces.map((piece, i) => {
        const prologue = piece.short === "";
        const name = prologue
          ? fit.prologue
            ? piece.name
            : undefined
          : fit.names
            ? piece.name
            : piece.short;
        return (
          <div
            key={i}
            data-piece={prologue ? "prologue" : "chapter"}
            className="st-piece"
            style={{ "--pages": piece.pages, "--fill": piece.fill, "--i": i } as CSSProperties}
          >
            <span className="st-track">
              <span className={cx("st-fill", plain ? "st-fill-all" : `st-spirit-${(i % 7) + 1}`)} />
            </span>
            {!plain && (
              <span className={cx("st-piece-name", piece.current && "st-now")}>
                {piece.current && <span className="st-ember" />}
                {name}
              </span>
            )}
            {!plain && (
              <span data-measure className="st-measure">
                {piece.current && <span className="st-ember" />}
                {piece.name}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ReadingPart({
  reading,
  nothing,
  rated,
  offline,
  onQueue,
  onChapters,
}: {
  reading: Reading;
  /** Opens the chapter map editor (phase 47). */
  onChapters: (openedFor: OpenedFor) => void;
  /** Not read yet. */
  nothing: boolean;
  rated: boolean;
  offline: boolean;
  /** Puts it in the queue; not given for a story there is nothing to plan of. */
  onQueue?: () => void;
}) {
  return (
    <section className="st-part" aria-labelledby="st-reading">
      <div className="st-head">
        <h2 id="st-reading" tabIndex={-1}>
          Reading
        </h2>
        {reading.queue !== undefined && (
          <Link to="/queue" className="st-queue">
            <Icon name="queue" />
            {reading.queue}
          </Link>
        )}
      </div>
      {nothing ? (
        <p className="st-text2">{rated ? "Not read yet" : "Not read yet, and not rated."}</p>
      ) : (
        <>
          <p className="st-pages">{reading.pages}</p>
          <Pieces pieces={reading.ribbon} />
          {reading.ribbonLine !== undefined && (
            <p className="st-ribbon-line">{reading.ribbonLine}</p>
          )}
          <dl className="st-numbers">
            {reading.numbers.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <ReadingButtons
        reading={reading}
        nothing={nothing}
        offline={offline}
        onQueue={onQueue}
        onChapters={onChapters}
      />
    </section>
  );
}

/** Add to queue (phase 43) and Track chapters (phase 47). */
function ReadingButtons({
  reading,
  nothing,
  offline,
  onQueue,
  onChapters,
}: {
  reading: Reading;
  nothing: boolean;
  offline: boolean;
  onQueue?: () => void;
  onChapters: (openedFor: OpenedFor) => void;
}) {
  const add = reading.queue === undefined && onQueue !== undefined;
  const track = !nothing && !reading.tracksChapters;
  if (!add && !track) return null;
  return (
    <div className="st-actions">
      {add && (
        <Change
          offline={offline}
          reason="You can add it when you’re back online"
          icon="queue-add"
          onPress={onQueue}
        >
          Add to queue
        </Change>
      )}
      {track && (
        <Button
          variant="quiet"
          onPress={() => {
            onChapters({ track: true });
          }}
        >
          Track chapters
        </Button>
      )}
    </div>
  );
}

function PartRow({ part, onEdit }: { part: Part; onEdit: (() => void) | undefined }) {
  return (
    <li className="st-row">
      <div className="st-row-line">
        <Icon name={part.state === "finished" ? "part-finished" : "part-open"} />
        <span className="st-row-words">
          <span>
            <strong>{part.name}</strong>
            {part.title !== undefined && <span className="st-text2"> {part.title}</span>}
          </span>
          {part.finished !== undefined && <span className="st-muted">{part.finished}</span>}
        </span>
        {part.pages !== undefined && <span className="st-muted st-row-end">{part.pages}</span>}
        {part.needsStart && onEdit !== undefined && (
          <span className="st-row-end">
            <Button variant="quiet" aria-label={`Add start page of ${part.name}`} onPress={onEdit}>
              Add start page
            </Button>
          </span>
        )}
      </div>
      {part.problem !== undefined && (
        <div className="st-problem">
          <p>
            <Icon name="alert" />
            {part.problem}
          </p>
          {onEdit !== undefined && (
            <Button variant="secondary" onPress={onEdit}>
              Fix the pages
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function ChaptersPart({
  chapters,
  onChapters,
}: {
  chapters: Chapters;
  onChapters: (openedFor: OpenedFor) => void;
}) {
  const { lead } = chapters;
  // A library story's chapters are the library's: no button leads to an editor there.
  const edit = (part: Part) =>
    chapters.canEdit
      ? () => {
          onChapters({ part: chapters.parts.indexOf(part) });
        }
      : undefined;
  // The current chapter leads in its own card, so it isn't listed again under it.
  const rows =
    lead === undefined ? chapters.parts : chapters.parts.filter((p) => p.state !== "current");
  return (
    <section className="st-part" aria-labelledby="st-chapters">
      <div className="st-head">
        <h2 id="st-chapters" tabIndex={-1}>
          Chapters
        </h2>
        {chapters.editPages && (
          <Button
            variant="quiet"
            onPress={() => {
              onChapters({});
            }}
          >
            <Icon name="pencil" />
            Edit pages
          </Button>
        )}
      </div>
      {chapters.state === "empty" ? (
        <div className="st-empty">
          <p className="st-strong">No chapters yet</p>
          <p className="st-text2">Add the parts and the pages they start on.</p>
          {chapters.canEdit && (
            <Button
              variant="secondary"
              onPress={() => {
                onChapters({});
              }}
            >
              Fill in pages
            </Button>
          )}
        </div>
      ) : (
        <>
          {lead !== undefined && (
            <div className="st-lead">
              <p className="st-lead-top">
                <span>
                  <span aria-hidden="true" className="st-ember" />
                  <strong>{lead.name}</strong>
                </span>
                <span className="st-muted">{lead.place}</span>
              </p>
              {lead.title !== undefined && <p className="st-lead-title">{lead.title}</p>}
              <span
                aria-hidden="true"
                className="st-line"
                style={{ "--fill": lead.fill } as CSSProperties}
              >
                <span />
              </span>
              <p className="st-lead-foot">
                <span>{lead.done}</span>
                <span>{lead.left}</span>
              </p>
            </div>
          )}
          <ul className="st-rows">
            {rows.map((part, i) => (
              <PartRow key={i} part={part} onEdit={edit(part)} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function SessionLine({
  entry,
  light,
  story,
}: {
  entry: SessionEntry;
  light: number;
  story: string;
}) {
  if (entry.kind === "gap") {
    return (
      <li className="st-gap">
        <span aria-hidden="true" className="st-ring" />
        {entry.words}
      </li>
    );
  }
  return (
    <li className="st-session" style={{ "--i": Math.min(light, 8) } as CSSProperties}>
      <Link
        to="/log/$id/edit"
        params={{ id: entry.id }}
        search={{ from: `/side-content/${story}` }}
        className="st-session-link"
      >
        <span aria-hidden="true" className={`st-light st-spirit-${7 - (light % 7)}`} />
        <span className="st-s-date">{entry.date}</span>
        <span className="st-s-day">{entry.day}</span>
        <span className="st-s-range">{entry.range}</span>
        <span className="st-s-chapters">
          {entry.chapters}
          {entry.tags.map((tag) => (
            <span key={tag} className="st-tag">
              {tag}
            </span>
          ))}
        </span>
        <span className="st-s-count">{entry.count}</span>
        <Icon name="chevron-right" />
      </Link>
    </li>
  );
}

export function SessionsPart({ reading, story }: { reading: Reading; story: string }) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const shown = all ? reading.sessions : reading.sessions.slice(0, reading.firstShown);
  const more = reading.sessions.length > reading.firstShown;
  // The button goes away as it opens the rest: the focus moves to the first one it showed.
  useEffect(() => {
    if (!all) return;
    const items = list.current?.querySelectorAll<HTMLAnchorElement>("li");
    const next = [...(items ?? [])].slice(reading.firstShown).find((li) => li.querySelector("a"));
    next?.querySelector("a")?.focus();
  }, [all, reading.firstShown]);
  const sessions = shown.filter((e) => e.kind === "session");
  return (
    <section className="st-part" aria-labelledby="st-sessions">
      <div className="st-head st-head-count">
        <h2 id="st-sessions" tabIndex={-1}>
          Sessions
        </h2>
        <span className="st-muted">{reading.sessionCount}</span>
      </div>
      <ol ref={list} className="st-thread">
        {shown.map((entry) => (
          <SessionLine
            key={entry.id}
            entry={entry}
            story={story}
            light={entry.kind === "session" ? sessions.indexOf(entry) : 0}
          />
        ))}
      </ol>
      {more && !all && (
        <Button
          variant="secondary"
          onPress={() => {
            setAll(true);
          }}
        >
          Show older sessions
        </Button>
      )}
      <p role="status" className="sr-only">
        {all ? `All ${reading.sessionCount} sessions shown` : ""}
      </p>
    </section>
  );
}
