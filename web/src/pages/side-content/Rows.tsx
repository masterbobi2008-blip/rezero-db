import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CoverPicture } from "../../components/CoverPicture";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { StatusIcon, statusWords } from "../../components/StatusIcon";
import { ToConfirmTag } from "../../components/ToConfirmTag";
import { formatDecimal } from "../../format/format";
import {
  campWords,
  cardLine,
  charactersWords,
  pagesCell,
  placementWords,
  sourceLine,
  type Group,
} from "./groups";
import type { Story } from "./model";

// One story, three ways (phase 31, Bobi's picks): a table row on the laptop and the tablet,
// a card on the phone, and a cover in the grid.

export const linkId = (id: string, group: string) => `sl-link-${group}-${id}`;

/** The first twelve rows come in one after another when the page opens. */
const rise = (i: number) => ({
  "data-rise": i < 12 ? "" : undefined,
  style: { "--sl-i": i } as CSSProperties,
});

export function Score({ story }: { story: Story }) {
  const line = story.score;
  if (line === undefined) return <span className="sl-muted">Unscored</span>;
  return (
    <span className="sl-score">
      <ScoreChip score={line.score} />
      {line.showUncapped && (
        <span className="sl-uncapped">{formatDecimal(line.uncapped.shown)} uncapped</span>
      )}
    </span>
  );
}

/** The spirit ribbon of a story being read: decoration, the pages cell carries the words. */
export function Spirit({ story }: { story: Story }) {
  if (story.progress === undefined) return null;
  const style = {
    "--done": story.progress.done,
    "--total": story.progress.total > 0 ? story.progress.total : 1,
  } as CSSProperties;
  return (
    <span aria-hidden="true" className="sl-ribbon" style={style}>
      <span className="sl-ribbon-fill" />
      <span className="sl-ribbon-cover" />
    </span>
  );
}

/** What a cover needs: the rankings' stories have it too (phase 41). */
type Covered = Pick<Story, "id" | "title" | "cover" | "coverKind">;

export function CoverBox({ story }: { story: Covered }) {
  const hidden = story.coverKind === "hidden";
  return (
    <span className="sl-coverbox">
      <CoverPicture
        src={hidden ? undefined : story.cover.image}
        fallback={
          <>
            <Icon name={hidden ? "eye-off" : "picture"} size={20} />
            <span>{hidden ? "Not reached yet" : "Cover coming"}</span>
          </>
        }
      />
    </span>
  );
}

/** The cover beside a title (18A): after a rest on it, or at once when its link is focused. */
export function TitleLink<S extends Covered>({
  story,
  id,
  quiet,
  onOpen,
}: {
  story: S;
  /** The link's own id, where something points at it. */
  id?: string;
  /** Don't open the cover for the focus the page itself gives back after a story. */
  quiet: boolean;
  onOpen: (story: S) => void;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const stop = () => {
    window.clearTimeout(timer.current);
  };
  const later = (value: boolean, ms: number) => {
    stop();
    timer.current = window.setTimeout(() => {
      setOpen(value);
    }, ms);
  };
  useEffect(() => stop, []);
  return (
    // Escape closes the cover (WCAG 1.4.13); the pointer may move onto it.
    <span
      className="sl-title-wrap"
      onMouseEnter={() => {
        later(true, 400);
      }}
      onMouseLeave={() => {
        later(false, 150);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          stop();
          setOpen(false);
        }
      }}
    >
      <Link
        id={id}
        to="/side-content/$id"
        params={{ id: story.id }}
        className="sl-title"
        onClick={() => {
          onOpen(story);
        }}
        onFocus={() => {
          if (!quiet) setOpen(true);
        }}
        onBlur={() => {
          stop();
          setOpen(false);
        }}
      >
        {story.title}
      </Link>
      {open && (
        <span className="sl-popover" role="img" aria-label={`Cover of ${story.title}`}>
          <CoverBox story={story} />
        </span>
      )}
    </span>
  );
}

export interface RowProps {
  story: Story;
  group: Group;
  i: number;
  /** A tablet moves placement, characters and camp under the name. */
  tablet: boolean;
  glow: boolean;
  onOpen: (story: Story) => void;
}

export function TableRow({ story, group, i, tablet, glow, onOpen }: RowProps) {
  return (
    <div
      role="row"
      className={cx("sl-row", group.kind === "reading" && "sl-row-reading", glow && "sl-glow")}
      data-flip={`${group.key}:${story.id}`}
      data-story={story.id}
      {...rise(i)}
    >
      <div role="cell" className="sl-name">
        <div className="sl-name-line">
          <TitleLink story={story} id={linkId(story.id, group.key)} quiet={glow} onOpen={onOpen} />
          {story.toConfirm && <ToConfirmTag>to confirm</ToConfirmTag>}
        </div>
        <div className="sl-source">{sourceLine(story, group.kind)}</div>
        {tablet && (
          <div className="sl-sub">
            {[placementWords(story), charactersWords(story), campWords(story)]
              .filter((p) => p !== "–")
              .join(" · ")}
          </div>
        )}
      </div>
      <div role="cell">
        <Score story={story} />
      </div>
      <div role="cell" className="sl-status">
        <StatusIcon status={story.status} decorative />
        {statusWords[story.status]}
      </div>
      <div role="cell">{pagesCell(story)}</div>
      {!tablet && (
        <>
          <div role="cell">{placementWords(story)}</div>
          <div role="cell">{charactersWords(story)}</div>
          <div role="cell">{campWords(story)}</div>
        </>
      )}
      <Spirit story={story} />
    </div>
  );
}

export function Card({
  story,
  group,
  i,
  glow,
  onPeek,
}: {
  story: Story;
  group: Group;
  i: number;
  glow: boolean;
  onPeek: (story: Story) => void;
}) {
  return (
    <li data-flip={`${group.key}:${story.id}`} data-story={story.id} {...rise(i)}>
      <button
        type="button"
        id={linkId(story.id, group.key)}
        className={cx("sl-card", glow && "sl-glow")}
        onClick={() => {
          onPeek(story);
        }}
      >
        <span className="sl-card-top">
          <span className="sl-card-title">
            <span className="sl-title">{story.title}</span>
            {story.toConfirm && <ToConfirmTag>to confirm</ToConfirmTag>}
          </span>
          <Score story={story} />
        </span>
        <span className="sl-source">{sourceLine(story, group.kind)}</span>
        <span className="sl-card-line">
          <StatusIcon status={story.status} decorative />
          {group.kind === "reading" && <span className="sr-only">Reading</span>}
          <span>{cardLine(story, group.kind)}</span>
        </span>
        <Spirit story={story} />
      </button>
    </li>
  );
}

export function CoverCard({
  story,
  group,
  i,
  glow,
  onOpen,
}: {
  story: Story;
  group: Group;
  i: number;
  glow: boolean;
  onOpen: (story: Story) => void;
}) {
  return (
    <li data-flip={`${group.key}:${story.id}`} data-story={story.id} {...rise(i)}>
      <Link
        id={linkId(story.id, group.key)}
        to="/side-content/$id"
        params={{ id: story.id }}
        className={cx("sl-covercard", glow && "sl-glow")}
        onClick={() => {
          onOpen(story);
        }}
      >
        <span className="sl-cover">
          <CoverBox story={story} />
          <Spirit story={story} />
        </span>
        <span className="sl-cover-title">{story.title}</span>
        <span className="sl-cover-line">
          <Score story={story} />
          <span className="sl-status">
            <StatusIcon status={story.status} decorative />
            {statusWords[story.status]}
          </span>
        </span>
      </Link>
    </li>
  );
}
