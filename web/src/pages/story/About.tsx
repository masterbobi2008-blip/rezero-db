import { Link } from "@tanstack/react-router";
import { useLayoutEffect, useState } from "react";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";
import { Popover } from "react-aria-components/Popover";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { Sheet } from "../log/Sheet";
import type { Person, Story, StoryFile } from "./model";
import { Change } from "./parts";

// The About tab (picks 5, 6, 15, 16): the cover beside the facts, people as chips, places
// with a pin, the notes and one quiet line per file.

const coverWords = {
  coming: "Cover coming",
  hidden: "Not reached yet",
  none: "No cover",
  shown: "Cover",
} as const;

export function AboutPart({
  story,
  offline,
  attachHere,
}: {
  story: Story;
  offline: boolean;
  /** A story with nothing in it yet has no Files part: Attach file sits by Set cover. */
  attachHere: boolean;
}) {
  const { cover, facts, focusNote } = story;
  return (
    <section className="st-part" aria-labelledby="st-about">
      <div className="st-head">
        <h2 id="st-about">About the story</h2>
      </div>
      {focusNote !== undefined && <p className="st-focus-note">{focusNote}</p>}
      <div className="st-facts">
        <div className={cx("st-cover", cover.kind === "shown" && "st-cover-shown")}>
          <Icon
            name={cover.kind === "coming" || cover.kind === "shown" ? "picture" : "no-picture"}
          />
          <span>{coverWords[cover.kind]}</span>
        </div>
        <dl>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {cover.shared !== undefined && <p className="st-muted">{cover.shared}</p>}
      <div className="st-actions">
        <Change offline={offline} variant="quiet" icon="upload">
          Set cover
        </Change>
        {cover.kind === "shown" && (
          <Change offline={offline} variant="quiet">
            Remove cover
          </Change>
        )}
        {attachHere && (
          <Change offline={offline} variant="quiet" icon="attach">
            Attach file
          </Change>
        )}
      </div>
    </section>
  );
}

function Chips({ label, people }: { label: string; people: readonly Person[] }) {
  if (people.length === 0) return null;
  return (
    <>
      <h3 className="st-label">{label}</h3>
      <ul className="st-chips">
        {people.map((person) => (
          <li key={person.id}>
            <Link to="/side-content" search={{ character: person.id }} className="st-chip">
              <strong>{person.name}</strong>
              <span className="st-muted">{person.seen}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function PeoplePart({ story }: { story: Story }) {
  const people = story.main.length + story.supporting.length > 0;
  const places = story.places.length > 0;
  if (!people && !places) return null;
  return (
    <section className="st-part" aria-labelledby="st-people">
      <div className="st-head">
        <h2 id="st-people">
          {people && places ? "People and places" : people ? "People" : "Places"}
        </h2>
      </div>
      <Chips label="Main" people={story.main} />
      <Chips label="Supporting" people={story.supporting} />
      {places && (
        <>
          {people && <h3 className="st-label">Places</h3>}
          <ul className="st-places">
            {story.places.map((place) => (
              <li key={place.id}>
                <Link to="/side-content" search={{ place: place.id }} className="st-place">
                  <Icon name="place" />
                  {place.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** A long note is cut, with a way to open it. */
export function NotesPart({ notes }: { notes: readonly string[] }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (el === null) return;
    const look = () => {
      setLong(el.scrollHeight > 176);
    };
    look();
  }, [el, notes]);
  if (notes.length === 0) return null;
  return (
    <section className="st-part" aria-labelledby="st-notes">
      <div className="st-head">
        <h2 id="st-notes">Notes</h2>
      </div>
      <div ref={setEl} className={cx("st-notes", long && !open && "st-cut")}>
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </div>
      {long && (
        <Button
          variant="quiet"
          aria-expanded={open}
          onPress={() => {
            setOpen((o) => !o);
          }}
        >
          {open ? "Show less" : "Show the whole note"}
        </Button>
      )}
    </section>
  );
}

/** The name cut in the middle: the ending (and a few letters before it) always shows. */
function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf(".");
  const keep = (dot === -1 ? 0 : name.length - dot) + 4;
  if (name.length <= keep + 6) return <span className="st-file-name">{name}</span>;
  return (
    <span className="st-file-name" title={name}>
      <span className="st-file-head">{name.slice(0, -keep)}</span>
      <span className="st-file-tail">{name.slice(-keep)}</span>
    </span>
  );
}

function FileActions({ file, offline }: { file: StoryFile; offline: boolean }) {
  return (
    <>
      <p className="st-muted">{file.added}</p>
      {file.missing !== true && (
        <Change offline={offline} variant="quiet">
          Open
        </Change>
      )}
      <Change offline={offline} variant="destructive">
        Remove
      </Change>
    </>
  );
}

function FileRow({ file, phone, offline }: { file: StoryFile; phone: boolean; offline: boolean }) {
  const [open, setOpen] = useState(false);
  const words = (
    <>
      <Icon name={file.missing === true ? "alert" : file.kind === "image" ? "picture" : "file"} />
      <FileName name={file.name} />
    </>
  );
  const more = (
    <IconButton
      icon="more"
      label={`More for ${file.name}`}
      onPress={() => {
        setOpen(true);
      }}
    />
  );
  return (
    <li className={cx("st-file", file.missing === true && "st-file-missing")}>
      {file.missing === true ? (
        <span className="st-file-main">
          {words}
          <span className="st-file-gone">File missing</span>
        </span>
      ) : (
        // Opening the file itself arrives with the media phase.
        <button type="button" className="st-file-main" aria-disabled={offline || undefined}>
          {words}
          <span className="st-muted">{file.size}</span>
        </button>
      )}
      {phone ? (
        <>
          {more}
          <Sheet isOpen={open} onOpenChange={setOpen} title={file.name} short className="st-sheet">
            <div className="st-menu">
              <FileActions file={file} offline={offline} />
            </div>
          </Sheet>
        </>
      ) : (
        <DialogTrigger isOpen={open} onOpenChange={setOpen}>
          {more}
          <Popover placement="bottom end" className="st-popover">
            <Dialog aria-label={file.name} className="st-menu">
              <FileActions file={file} offline={offline} />
            </Dialog>
          </Popover>
        </DialogTrigger>
      )}
    </li>
  );
}

export function FilesPart({
  files,
  phone,
  offline,
}: {
  files: readonly StoryFile[];
  phone: boolean;
  offline: boolean;
}) {
  return (
    <section className="st-part" aria-labelledby="st-files">
      <div className="st-head">
        <h2 id="st-files" tabIndex={-1}>
          Files
        </h2>
      </div>
      {files.length === 0 ? (
        <p className="st-text2">No files yet</p>
      ) : (
        <ul className="st-files">
          {files.map((file) => (
            <FileRow key={file.id} file={file} phone={phone} offline={offline} />
          ))}
        </ul>
      )}
      <Change offline={offline} variant="quiet" icon="attach">
        Attach file
      </Change>
    </section>
  );
}
