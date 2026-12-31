import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components/Tabs";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { Loading, Skeleton } from "../../components/Skeleton";
import { StatusIcon, statusWords } from "../../components/StatusIcon";
import { formatAsOf } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { useReturnToChapters, type OpenedFor } from "../chapters/visit";
import { useScrolledPast } from "../side-content/useScrolledPast";
import { AboutPart, FilesPart, NotesPart, PeoplePart, TranslatorPart, type Media } from "./About";
import type { Blocker, Story } from "./model";
import { Change } from "./parts";
import { OthersPart, RatingPart } from "./Rating";
import { ChaptersPart, ReadingPart, SessionsPart } from "./Reading";
import "./story.css";

// A side story's page (phase 33, Bobi's picks in docs/design/story-page-picks.md): a centred
// title over the scene, then two columns on the laptop, or three tabs on a tablet and a phone.
// It works nothing out: every word, number and share is in the story it is given.

export type TabKey = "reading" | "rating" | "about";

export type ConfirmState = "idle" | "saving" | "done" | "gone" | "failed";

export interface StoryPageProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed" | "not-found" | "no-copy";
  story: Story | undefined;
  offline: boolean;
  /** When the kept copy being shown was made. */
  asOf?: string;
  errorId?: string;
  tab: TabKey;
  onTab: (tab: TabKey) => void;
  confirm: ConfirmState;
  onConfirm: () => void;
  onDelete: () => void;
  onRetry: () => void;
  /** The list the way back leads to: the one the story was opened from. */
  backTo?: "Side content" | "Rankings";
  onBack: () => void;
  onList: () => void;
  onLog: () => void;
  onQueue: () => void;
  /** Opens the chapter map editor (phase 47). */
  onChapters: (openedFor: OpenedFor) => void;
  onEdit: () => void;
  media: Omit<Media, "offline">;
}

const offlineWords =
  "You’re offline. This is the copy saved on this device. You can make changes when you’re back.";

const tabs: readonly [TabKey, string][] = [
  ["reading", "Reading"],
  ["rating", "Rating"],
  ["about", "About"],
];

function Score({ story }: { story: Story }) {
  return story.score === undefined ? (
    <span className="st-text2">Unscored</span>
  ) : (
    <ScoreChip score={story.score} />
  );
}

/** Opens the story's PDF in Google Drive, in a tab of its own. */
function OpenPdf({ href, offline }: { href: string; offline: boolean }) {
  if (offline) {
    return (
      <Change offline reason="You can open the PDF when you’re back online" icon="reading">
        Open
      </Change>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="st-open"
      aria-label="Open the PDF in a new tab"
    >
      <Icon name="reading" />
      Open
    </a>
  );
}

/** A state that is only a message: centred on the band, its headline the page's h1. */
function Message({
  title,
  children,
  action,
  onPress,
  role,
}: {
  title: string;
  children: ReactNode;
  action: string;
  onPress: () => void;
  role?: "alert";
}) {
  return (
    <div className="st-message" role={role}>
      <h1 className="font-serif text-title font-medium">{title}</h1>
      {children}
      <Button variant="secondary" onPress={onPress}>
        {action}
      </Button>
    </div>
  );
}

function ConfirmBar({
  confirm,
  offline,
  phone,
  onConfirm,
}: {
  confirm: ConfirmState;
  offline: boolean;
  phone: boolean;
  onConfirm: () => void;
}) {
  const saving = confirm === "saving";
  const done = confirm === "done";
  const failed = confirm === "failed";
  const title = done ? "Entry confirmed" : failed ? "Couldn't confirm it" : "Not confirmed yet";
  const line = done
    ? undefined
    : offline
      ? "You can confirm when you’re back online."
      : failed
        ? "Check your connection."
        : phone
          ? "Check it, then confirm."
          : "Check the details, characters, camp and places, then confirm.";
  return (
    <div className={cx("st-confirm", failed && "st-confirm-failed", done && "st-confirm-done")}>
      <div className="st-confirm-words">
        <p className="st-strong">
          {done && <Icon name="part-finished" />}
          {failed && <Icon name="alert" />}
          {title}
        </p>
        {line !== undefined && <p className="st-confirm-line">{line}</p>}
      </div>
      {!done && (
        <Change
          offline={offline}
          icon={saving ? "spinner" : failed ? "refresh" : "confirm"}
          onPress={saving ? undefined : onConfirm}
        >
          {saving ? "Confirming…" : failed ? "Try again" : "Confirm entry"}
        </Change>
      )}
    </div>
  );
}

function Danger({
  story,
  offline,
  onDelete,
  onShow,
}: {
  story: Story;
  offline: boolean;
  onDelete: () => void;
  onShow: (kind: Blocker["kind"]) => void;
}) {
  const blocked = story.blockers.length > 0;
  return (
    <div className="st-end">
      <span className={cx(blocked && "st-off")}>
        <Change
          offline={offline || blocked}
          variant="destructive"
          icon="bin"
          onPress={onDelete}
          aria-describedby="st-delete-why"
        >
          Delete story
        </Change>
      </span>
      <p id="st-delete-why" className="st-text2">
        {blocked ? story.blockedWords : "It stays in the Trash for 30 days."}
      </p>
      {blocked && (
        <div className="st-actions">
          {story.blockers.map((b) =>
            b.kind === "queue" ? (
              <Link key={b.kind} to="/queue" className="st-textlink">
                <Icon name="queue" />
                {b.words}
              </Link>
            ) : (
              <Button
                key={b.kind}
                variant="quiet"
                onPress={() => {
                  onShow(b.kind);
                }}
              >
                <Icon name={b.kind === "sessions" ? "history" : "attach"} />
                {b.words}
              </Button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export function StoryPage(props: StoryPageProps) {
  const { scene, status, story, offline, asOf, tab, onTab, confirm } = props;
  const backTo = props.backTo ?? "Side content";
  const phone = useMediaQuery("(max-width: 700px)");
  const compact = useMediaQuery("(max-width: 1000px)");
  const installed = useInstalledApp() && phone;
  const [actions, setActions] = useState<HTMLDivElement | null>(null);
  const past = useScrolledPast(actions);
  const title = useRef<HTMLHeadingElement>(null);

  // The confirm button goes away once it has worked: the focus goes to the story's name.
  useEffect(() => {
    if (confirm === "done") title.current?.focus({ preventScroll: true });
  }, [confirm]);

  // "See the sessions" and "See the file": at once when the part is on the page, else after
  // its tab has opened.
  const wanted = useRef<string>(undefined);
  const reveal = (id: string): boolean => {
    const el = document.getElementById(id);
    if (el === null) return false;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "start" });
    return true;
  };
  useEffect(() => {
    if (wanted.current !== undefined && reveal(wanted.current)) wanted.current = undefined;
  }, [tab]);

  const ready = status === "ready" && story !== undefined;
  useReturnToChapters(ready, story?.chapters === undefined ? "st-reading" : "st-chapters");
  const read = ready && story.reading.sessions.length > 0;
  const rated = ready && (story.rating !== undefined || story.others.length > 0);
  const nothing = ready && !read && !rated;
  // The bar stays to say "Entry confirmed" after the server's answer no longer asks for it.
  const toConfirm = ready && ((story.toConfirm && confirm !== "gone") || confirm === "done");

  const banner = offline && ready && (
    <OfflineBanner force className="relative mt-4">
      {offlineWords}
    </OfflineBanner>
  );

  const body = () => {
    if (!ready) return null;
    const from = `story-${story.id}`;
    const reading = (
      <ReadingPart
        reading={story.reading}
        nothing={!read}
        rated={rated}
        offline={offline}
        onQueue={
          story.status === "upcoming" || story.status === "reading" ? props.onQueue : undefined
        }
        onChapters={props.onChapters}
      />
    );
    const chapters = read && story.chapters !== undefined && (
      <ChaptersPart chapters={story.chapters} onChapters={props.onChapters} />
    );
    const sessions = read && <SessionsPart reading={story.reading} story={story.id} />;
    const rating = (
      <RatingPart rating={story.rating} noteUnscored={story.noteUnscored} from={from} />
    );
    const others = (
      <OthersPart
        others={story.others}
        note={story.rating === undefined ? undefined : story.ratingNote}
        from={from}
      />
    );
    const media: Media = { ...props.media, offline };
    const about = <AboutPart story={story} phone={phone} attachHere={nothing} media={media} />;
    const people = <PeoplePart story={story} />;
    const notes = (
      <>
        <NotesPart notes={story.notes} />

        <TranslatorPart notes={story.library?.notes ?? []} />
      </>
    );
    const files = (!nothing || story.files.length > 0) && (
      <FilesPart files={story.files} phone={phone} media={media} />
    );
    const end = (
      <Danger
        story={story}
        offline={offline}
        onDelete={props.onDelete}
        onShow={(kind) => {
          const id = kind === "files" ? "st-files" : "st-sessions";
          if (reveal(id)) return;
          wanted.current = id;
          onTab(kind === "files" ? "about" : "reading");
        }}
      />
    );

    // A story with nothing in it yet: the empty parts step aside (20B).
    if (nothing) {
      return (
        <>
          <div className="st-columns st-columns-nothing">
            {compact && <div>{reading}</div>}
            <div>
              {story.noteUnscored !== undefined && rating}
              {about}
              {people}
              {notes}
              {files}
            </div>
            {!compact && <div>{reading}</div>}
          </div>
          {end}
        </>
      );
    }
    if (compact && read) {
      return (
        <Tabs
          selectedKey={tab}
          onSelectionChange={(key) => {
            onTab(key as TabKey);
          }}
          className="st-tabs"
        >
          <TabList aria-label="Parts of the story" className="st-tablist">
            {tabs.map(([key, words]) => (
              <Tab key={key} id={key} className="st-tab">
                {words}
              </Tab>
            ))}
          </TabList>
          <TabPanel id="reading" className="st-panel">
            {reading}
            <div className="st-pair">
              <div>{chapters}</div>
              <div>{sessions}</div>
            </div>
          </TabPanel>
          <TabPanel id="rating" className="st-panel st-pair">
            <div>{rating}</div>
            <div>{others}</div>
          </TabPanel>
          <TabPanel id="about" className="st-panel">
            <div className="st-pair">
              <div>{about}</div>
              <div>
                {people}
                {notes}
                {files}
              </div>
            </div>
            {end}
          </TabPanel>
        </Tabs>
      );
    }
    if (compact) {
      return (
        <>
          <div className="st-one">
            {reading}
            {rating}
            {others}
            {about}
            {people}
            {notes}
            {files}
          </div>
          {end}
        </>
      );
    }
    return (
      <>
        <div className="st-columns">
          <div>
            {reading}
            {chapters}
            {sessions}
          </div>
          <div>
            {rating}
            {others}
            {about}
            {people}
            {notes}
            {files}
          </div>
        </div>
        {end}
      </>
    );
  };

  return (
    <div
      className={cx("lg-page st-page", installed && "st-installed", toConfirm && "st-has-confirm")}
    >
      <Band scene={scene} />
      <div className="st-wrap">
        {!phone && banner}
        {(ready || status === "loading") && (
          <Button variant="secondary" onPress={props.onBack}>
            <Icon name="arrow-left" />
            {backTo}
          </Button>
        )}

        {/* A heading per page, before the story’s name has arrived. */}
        {status === "loading" && <h1 className="sr-only">Story</h1>}

        {status === "loading" && (
          <Loading>
            <div className="soft-shade st-title st-loading">
              <Skeleton className="st-sk-title" />
              <Skeleton className="st-sk-detail" />
              <Skeleton className="st-sk-chips" />
              <Skeleton className="st-sk-buttons" />
            </div>
            <div className="st-columns">
              <div>
                <Skeleton className="st-sk-part" />
                <Skeleton className="st-sk-part" />
              </div>
              <div>
                <Skeleton className="st-sk-part" />
              </div>
            </div>
          </Loading>
        )}

        {status === "failed" && (
          <Message
            title="Couldn't load this story"
            action="Try again"
            onPress={props.onRetry}
            role="alert"
          >
            <p>Check your connection and try again.</p>
            {props.errorId !== undefined && <p className="st-muted">Error ID: {props.errorId}</p>}
          </Message>
        )}
        {status === "not-found" && (
          <Message title="Story not found" action="Go to Side content" onPress={props.onList}>
            <p>
              It may have been deleted, or the address is wrong. Deleted stories stay in the Trash
              for 30 days.
            </p>
          </Message>
        )}
        {status === "no-copy" && (
          <Message
            title="This story isn’t saved on this device"
            action="Go to Side content"
            onPress={props.onList}
          >
            <p>
              Connect to the internet to open it. Stories you’ve opened before also work offline.
            </p>
          </Message>
        )}

        {ready && (
          <header className="soft-shade st-title">
            <h1 ref={title} tabIndex={-1} className="font-serif text-title font-medium">
              {story.title}
            </h1>
            <p className="st-detail">{story.detail}</p>
            <p className="st-marks">
              <span className="st-status">
                <StatusIcon status={story.status} decorative />
                {statusWords[story.status]}
              </span>
              <Score story={story} />
              {toConfirm && confirm !== "done" && <span className="st-tag">to confirm</span>}
              {story.library?.translation !== undefined && (
                <span className="st-tag st-tag-plain">{story.library.translation}</span>
              )}
            </p>
            {story.uncapped !== undefined && <p className="st-uncapped">{story.uncapped}</p>}
            {asOf !== undefined && (
              <p className="st-asof">
                <Icon name="history" size={16} />
                {formatAsOf(asOf)}
              </p>
            )}
            <div ref={setActions} className="st-title-actions">
              {story.library?.open !== undefined && (
                <OpenPdf href={story.library.open} offline={offline} />
              )}
              <Change
                offline={offline}
                reason="You can log reading when you’re back online"
                icon="plus"
                onPress={props.onLog}
              >
                Log reading
              </Change>
              <Change
                offline={offline}
                reason="You can edit when you’re back online"
                icon="pencil"
                onPress={props.onEdit}
              >
                Edit
              </Change>
            </div>
          </header>
        )}
        {phone && banner}
        {body()}
      </div>

      {ready && past && (
        <div className="st-slim">
          <div className="st-slim-in">
            <Button
              variant="secondary"
              iconOnly
              aria-label={`Back to ${backTo}`}
              onPress={props.onBack}
            >
              <Icon name="arrow-left" />
            </Button>
            <span className="st-slim-title">{story.title}</span>
            <Score story={story} />
            {!phone && (
              <Change offline={offline} icon="plus" onPress={props.onLog}>
                Log reading
              </Change>
            )}
          </div>
        </div>
      )}

      {toConfirm && (
        <ConfirmBar confirm={confirm} offline={offline} phone={phone} onConfirm={props.onConfirm} />
      )}
      <p role="status" className="sr-only">
        {confirm === "saving"
          ? "Confirming…"
          : confirm === "done"
            ? "Entry confirmed"
            : confirm === "failed"
              ? "Couldn't confirm it. Check your connection."
              : ""}
      </p>
    </div>
  );
}
