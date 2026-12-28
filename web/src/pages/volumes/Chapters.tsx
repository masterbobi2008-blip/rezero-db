import { useState, type CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Button } from "../../components/Button";
import { Icon } from "../../components/icons";
import { Dot } from "./parts";

type Chapters = Schemas["VolumeChapters"];
type Part = Schemas["VolumePart"];

/** One of the seven spirits, by the piece's place in the ribbon. */
const spirit = (i: number) => `var(--spirit-${String((i % 7) + 1)})`;

/**
 * A volume's chapters (picks 8C): the ribbon, then a row for each part, one of them open with its
 * pages, its days and its pace.
 */
export function VolumeChapters({
  chapters,
  onEdit,
}: {
  chapters: Chapters;
  /** Opens the page where the start pages are filled in (phase 47). */
  onEdit: () => void;
}) {
  const [open, setOpen] = useState(chapters.open);
  const { state, parts } = chapters;
  return (
    <section aria-labelledby="vl-chapters" className="vl-part">
      <div className="vl-part-head">
        <h2 id="vl-chapters" tabIndex={-1}>
          Chapters
        </h2>
        {chapters.note !== "" && <span className="vl-note">{chapters.note}</span>}
        {chapters.editPages && (
          <span className="vl-editpages">
            <Button variant="quiet" onPress={onEdit}>
              <Icon name="pencil" />
              Edit pages
            </Button>
          </span>
        )}
      </div>

      {state === "complete" && (
        <>
          <Pieces parts={parts} open={open} />
          <ul className="vl-chapters">
            {parts.map((part, i) => (
              <Chapter
                key={part.name}
                part={part}
                id={`vl-part-${String(i)}`}
                open={i === open}
                onOpen={() => {
                  setOpen(i);
                }}
              />
            ))}
          </ul>
          {chapters.total !== undefined && <p className="vl-total">Total: {chapters.total}</p>}
        </>
      )}

      {state === "pagesToFill" && (
        <>
          <ul className="vl-chapters">
            {parts.map((part) => (
              <li key={part.name} className="vl-chapter-line">
                <span className="vl-strong">{part.name}</span>
                <span className="vl-note">
                  {part.needsStart ? "page to fill in" : (part.span ?? "")}
                </span>
              </li>
            ))}
          </ul>
          <p className="vl-later-text">
            Add the pages they start on to see your days and pace for each part.
          </p>
          {chapters.canEdit && <FillIn onPress={onEdit} />}
        </>
      )}

      {state === "empty" && (
        <div className="vl-nothing">
          <p className="vl-strong">No chapters yet</p>
          <p className="vl-later-text">Add the parts and the pages they start on.</p>
          {chapters.canEdit && <FillIn onPress={onEdit} />}
        </div>
      )}
    </section>
  );
}

function FillIn({ onPress }: { onPress: () => void }) {
  return (
    <p className="vl-fillin">
      <Button variant="secondary" onPress={onPress}>
        <Icon name="ruler" />
        Fill in pages
      </Button>
    </p>
  );
}

function Pieces({ parts, open }: { parts: readonly Part[]; open: number }) {
  return (
    <div aria-hidden="true" className="vl-pieces">
      {parts.map((part, i) => (
        <span
          key={part.name}
          className={cx(
            "vl-piece",
            part.state === "finished" && "vl-piece-full",
            i === open && "vl-piece-open",
          )}
          style={
            {
              "--pages": part.size,
              "--fill": part.fill,
              "--spirit": spirit(i),
              "--vl-i": i,
            } as CSSProperties
          }
        >
          <span className="vl-piece-track">
            <span className="vl-piece-fill" />
          </span>
          <span className="vl-piece-name">{part.short}</span>
        </span>
      ))}
    </div>
  );
}

function Chapter({
  part,
  id,
  open,
  onOpen,
}: {
  part: Part;
  id: string;
  open: boolean;
  onOpen: () => void;
}) {
  const current = part.state === "current";
  return (
    <li className={cx("vl-chapter", open && "vl-chapter-open")}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onOpen}>
        <span className="vl-chapter-name">
          {current && <Dot state="reading" />}
          <span className="vl-strong">{part.name}</span>
          {!open && part.title !== undefined && (
            <span className="vl-chapter-title"> {part.title}</span>
          )}
        </span>
        <span className="vl-note">{open ? part.span : part.pages}</span>
      </button>
      <div id={id} hidden={!open}>
        {open && (
          <div className="vl-chapter-in">
            {part.title !== undefined && <h3>{part.title}</h3>}
            {part.state === "open" && part.days.length === 0 ? (
              <>
                {part.pages !== undefined && <p className="vl-chapter-line-1">{part.pages}</p>}
                {part.line !== undefined && <p className="vl-note">{part.line}</p>}
              </>
            ) : (
              part.line !== undefined && <p className="vl-chapter-line-1">{part.line}</p>
            )}
            {current && (
              <span
                aria-hidden="true"
                className="vl-track vl-track-chapter"
                style={{ "--fill": part.fill } as CSSProperties}
              >
                <span className="vl-fill" />
              </span>
            )}
            {part.days.length > 0 && <Days days={part.days} />}
          </div>
        )}
      </div>
    </li>
  );
}

/** A mark for each day; the one it was finished on has a tick, and the month follows its days. */
function Days({ days }: { days: readonly Schemas["VolumeDay"][] }) {
  return (
    <ul className="vl-days" aria-label="Days read">
      {days.map((day, i) => (
        <li key={`${day.said}-${String(i)}`}>
          <span className="sr-only">{day.said}</span>
          <span aria-hidden="true" className={cx("vl-day", day.finished && "vl-day-finished")}>
            {day.day}
            {day.finished && " ✓"}
          </span>
          {day.month !== undefined && (
            <span aria-hidden="true" className="vl-month">
              {day.month}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
