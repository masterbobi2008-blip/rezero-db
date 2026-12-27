import { Link } from "@tanstack/react-router";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";
import { FileTrigger } from "react-aria-components/FileTrigger";
import { Popover } from "react-aria-components/Popover";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { TextField } from "../../components/TextField";
import { Sheet } from "../log/Sheet";
import type { Cover, LibraryNotes, Person, Story, StoryFile } from "./model";
import { Change } from "./parts";

// The About tab (picks 5, 6, 15, 16): the cover beside the facts, people as chips, places
// with a pin, the notes and one quiet line per file.

const coverWords = {
  coming: "Cover coming",
  hidden: "Not reached yet",
  none: "No cover",
} as const;

/** What the page can do with covers and files, and what is going on with them. */
export interface Media {
  offline: boolean;
  busy?: "cover" | "attach" | "removing";
  /** The files the store no longer holds. */
  missing: ReadonlySet<string>;
  onSetCover: (file: File) => void;
  /** Resolves to what is wrong with the link, or to nothing when the cover is set. */
  onCoverLink: (url: string) => Promise<string | undefined>;
  onRemoveCover: () => void;
  onAttach: (file: File) => void;
  onRemoveFile: (id: string) => void;
}

const pictures = ["image/jpeg", "image/png", "image/webp"];
// What the picker offers. The server decides what is allowed, by the file's bytes.
const documents = [...pictures, ".pdf", ".epub", ".doc", ".docx"];

/** A button that opens the device's file picker. */
function Pick({
  accept,
  icon,
  sending,
  media,
  onFile,
  children,
}: {
  accept: string[];
  icon: "upload" | "attach";
  sending: boolean;
  media: Media;
  onFile: (file: File) => void;
  children: ReactNode;
}) {
  const unavailable = media.offline || media.busy !== undefined;
  const button = (
    <Change offline={unavailable} variant="quiet" icon={sending ? "spinner" : icon}>
      {sending ? "Uploading…" : children}
    </Change>
  );
  if (unavailable) return button;
  return (
    <FileTrigger
      acceptedFileTypes={accept}
      onSelect={(list) => {
        const file = list?.[0];
        if (file !== undefined) onFile(file);
      }}
    >
      {button}
    </FileTrigger>
  );
}

/** The one field behind "From a link". The server says what is wrong with a link. */
function LinkForm({ media, onDone }: { media: Media; onDone: () => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const send = async () => {
    if (asking) return;
    if (url.trim() === "") {
      setError("Paste a link to a picture.");
      return;
    }
    setAsking(true);
    setError(undefined);
    const wrong = await media.onCoverLink(url.trim());
    setAsking(false);
    if (wrong === undefined) onDone();
    else setError(wrong);
  };
  return (
    <form
      className="st-link-form"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <TextField
        label="Link to a picture"
        hint="A JPEG, PNG or WebP, up to 10 MB."
        type="url"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={url}
        onChange={(next) => {
          setUrl(next);
          setError(undefined);
        }}
        error={error}
      />
      <Button type="submit" variant="primary" isPending={asking}>
        Set cover
      </Button>
    </form>
  );
}

function FromLink({ phone, media }: { phone: boolean; media: Media }) {
  const [open, setOpen] = useState(false);
  const unavailable = media.offline || media.busy !== undefined;
  const button = (
    <Change
      offline={unavailable && !open}
      variant="quiet"
      icon="link"
      onPress={() => {
        setOpen(true);
      }}
    >
      From a link
    </Change>
  );
  const form = (
    <LinkForm
      media={media}
      onDone={() => {
        setOpen(false);
      }}
    />
  );
  if (phone) {
    return (
      <>
        {button}
        <Sheet
          isOpen={open}
          onOpenChange={setOpen}
          title="Cover from a link"
          short
          className="st-sheet"
        >
          {form}
        </Sheet>
      </>
    );
  }
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      {button}
      <Popover placement="bottom start" className="st-popover">
        <Dialog aria-label="Cover from a link" className="st-menu">
          {form}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

function CoverBox({ cover }: { cover: Cover }) {
  // The picture that failed to load: a new one gets its own try.
  const [broken, setBroken] = useState<string>();
  const image = cover.kind === "coming" ? cover.image : undefined;
  if (image !== undefined && image !== broken) {
    return (
      <div className="st-cover st-cover-picture">
        <img
          src={image}
          alt="Cover"
          onError={() => {
            setBroken(image);
          }}
        />
      </div>
    );
  }
  const gone = image !== undefined;
  return (
    <div className={cx("st-cover", gone && "st-gone")}>
      <Icon name={gone ? "alert" : cover.kind === "coming" ? "picture" : "no-picture"} />
      <span>{gone ? "File missing" : coverWords[cover.kind]}</span>
    </div>
  );
}

export function AboutPart({
  story,
  attachHere,
  phone,
  media,
}: {
  story: Story;
  phone: boolean;
  /** A story with nothing in it yet has no Files part: Attach file sits by Set cover. */
  attachHere: boolean;
  media: Media;
}) {
  const { cover, facts, focusNote } = story;
  return (
    <section className="st-part" aria-labelledby="st-about">
      <div className="st-head">
        <h2 id="st-about" tabIndex={-1}>
          About the story
        </h2>
      </div>
      {focusNote !== undefined && <p className="st-focus-note">{focusNote}</p>}
      <div className="st-facts">
        <CoverBox cover={cover} />
        <dl>
          {facts.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {cover.shared !== undefined && <p className="st-muted">{cover.shared}</p>}
      <div className="st-actions">
        <Pick
          accept={pictures}
          icon="upload"
          sending={media.busy === "cover"}
          media={media}
          onFile={media.onSetCover}
        >
          Set cover
        </Pick>
        <FromLink phone={phone} media={media} />
        {/* On a hidden cover it is always there, so it says nothing about what is behind it. */}
        {cover.kind !== "none" && (
          <Change
            offline={media.offline || media.busy !== undefined}
            variant="quiet"
            onPress={media.onRemoveCover}
          >
            Remove cover
          </Change>
        )}
        {attachHere && (
          <Pick
            accept={documents}
            icon="attach"
            sending={media.busy === "attach"}
            media={media}
            onFile={media.onAttach}
          >
            Attach file
          </Pick>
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

/** A long text is cut, with a way to open it. */
function Long({ all, children }: { all: string; children: ReactNode }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (el === null) return;
    const look = () => {
      setLong(el.scrollHeight > 176);
    };
    look();
  }, [el, children]);
  return (
    <>
      <div ref={setEl} className={cx("st-notes", long && !open && "st-cut")}>
        {children}
      </div>
      {long && (
        <Button
          variant="quiet"
          aria-expanded={open}
          onPress={() => {
            setOpen((o) => !o);
          }}
        >
          {open ? "Show less" : all}
        </Button>
      )}
    </>
  );
}

export function NotesPart({ notes }: { notes: readonly string[] }) {
  if (notes.length === 0) return null;
  return (
    <section className="st-part" aria-labelledby="st-notes">
      <div className="st-head">
        <h2 id="st-notes">Notes</h2>
      </div>
      <Long all="Show the whole note">
        {notes.map((note, i) => (
          <p key={i}>{note}</p>
        ))}
      </Long>
    </section>
  );
}

/** What the translators wrote beside the story (phase 39.2), chapter by chapter. */
export function TranslatorPart({ notes }: { notes: readonly LibraryNotes[] }) {
  if (notes.length === 0) return null;
  return (
    <section className="st-part" aria-labelledby="st-translator">
      <div className="st-head">
        <h2 id="st-translator">Translator’s notes</h2>
      </div>
      <Long all="Show all the notes">
        {notes.map((part, i) => (
          <div key={i} className="st-translator">
            {part.name !== undefined && (
              <h3 className="st-label">
                {part.title === undefined ? part.name : `${part.name}: ${part.title}`}
              </h3>
            )}
            {part.notes.map((note, n) => (
              <p key={n} className="st-note">
                {note}
              </p>
            ))}
            {part.credits.map((credit, n) => (
              <p key={n} className="st-note st-muted">
                {credit}
              </p>
            ))}
          </div>
        ))}
      </Long>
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

function FileActions({
  file,
  media,
  onDone,
}: {
  file: StoryFile;
  media: Media;
  onDone: () => void;
}) {
  const href = media.offline || media.missing.has(file.id) ? undefined : file.href;
  return (
    <>
      <p className="st-muted">{file.added}</p>
      {href !== undefined && (
        <a href={href} target="_blank" rel="noopener" className="st-textlink" onClick={onDone}>
          Open
        </a>
      )}
      <Change
        offline={media.offline || media.busy !== undefined}
        variant="destructive"
        onPress={() => {
          onDone();
          media.onRemoveFile(file.id);
        }}
      >
        Remove
      </Change>
    </>
  );
}

function FileRow({ file, phone, media }: { file: StoryFile; phone: boolean; media: Media }) {
  const [open, setOpen] = useState(false);
  const gone = media.missing.has(file.id);
  const href = media.offline || gone ? undefined : file.href;
  const close = () => {
    setOpen(false);
  };
  const more = (
    <IconButton
      icon="more"
      label={`More for ${file.name}`}
      onPress={() => {
        setOpen(true);
      }}
    />
  );
  const line = (
    <>
      <Icon name={gone ? "alert" : file.kind === "image" ? "picture" : "file"} />
      <FileName name={file.name} />
      <span className="st-muted">{gone ? "File missing" : file.size}</span>
    </>
  );
  return (
    <li className={cx("st-file", gone && "st-gone")}>
      {href === undefined ? (
        <span className="st-file-main">{line}</span>
      ) : (
        <a href={href} target="_blank" rel="noopener" className="st-file-main">
          {line}
        </a>
      )}
      {phone ? (
        <>
          {more}
          <Sheet isOpen={open} onOpenChange={setOpen} title={file.name} short className="st-sheet">
            <div className="st-menu">
              <FileActions file={file} media={media} onDone={close} />
            </div>
          </Sheet>
        </>
      ) : (
        <DialogTrigger isOpen={open} onOpenChange={setOpen}>
          {more}
          <Popover placement="bottom end" className="st-popover">
            <Dialog aria-label={file.name} className="st-menu">
              <FileActions file={file} media={media} onDone={close} />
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
  media,
}: {
  files: readonly StoryFile[];
  phone: boolean;
  media: Media;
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
            <FileRow key={file.id} file={file} phone={phone} media={media} />
          ))}
        </ul>
      )}
      <div className="st-actions">
        <Pick
          accept={documents}
          icon="attach"
          sending={media.busy === "attach"}
          media={media}
          onFile={media.onAttach}
        >
          Attach file
        </Pick>
      </div>
    </section>
  );
}
