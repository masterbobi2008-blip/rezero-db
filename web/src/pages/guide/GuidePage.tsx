import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GuideView } from "../../api/calls";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { Loading, Skeleton } from "../../components/Skeleton";
import { sumLine } from "../../components/sumLine";
import { formatAsOf } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { SectionTabs } from "../../shell/SectionTabs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { Sheet } from "../log/Sheet";
import { useOpening } from "../names/useOpening";
import "../side-content/side-content.css";
import type { CameFrom } from "./address";
import { TopicDrawing } from "./Drawing";
import { cut, wordsOf, type GuideTopic } from "./find";
import "./guide.css";
import { Pieces, Topics } from "./Topics";
import { focusTopic, useCurrent } from "./useCurrent";

// How it's calculated (phase 65, Bobi's picks in docs/design/how-its-calculated-picks.md): one long
// page to read, a small drawing with its line of maths in every topic, the topics at the side with
// a search over them, and on the phone a button on top. Every number, sentence and place on a
// drawing comes ready from the server.

/** How long the first opening of a visit lasts. */
const openingTime = 1100;

export interface GuidePageProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: GuideView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  /** The topic in the address; "" at the top. */
  topic: string;
  /** The topic an info icon led to, and the page it stood on. */
  plate?: string;
  from?: CameFrom;
  /** Changes the address; `step` makes it a step for the Back button. */
  onTopic: (id: string, step?: boolean) => void;
  onBack: () => void;
  onRetry: () => void;
}

export function GuidePage(props: GuidePageProps) {
  const { scene, status, view, offline, asOf, errorId, onRetry } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const ready = status === "ready" && view !== undefined;
  const opening = useOpening("guide", ready, openingTime);

  return (
    <div
      className={cx(
        "lg-page sl-page gd-page",
        installed && "sl-installed",
        opening !== "done" && motion !== "off" && `gd-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap gd-wrap">
        <SectionTabs section="explore" />
        {offline && (
          <OfflineBanner force className="gd-offline">
            You’re offline. This is the copy saved on this device.
          </OfflineBanner>
        )}
        <header className="soft-shade soft-shade-tabs gd-title">
          <h1>How it’s calculated</h1>
          {ready && asOf !== undefined && (
            <p className="sl-asof">
              <Icon name="history" size={16} />
              {formatAsOf(asOf)}
            </p>
          )}
        </header>
        {status === "loading" && <Waiting phone={phone} />}
        {status === "failed" && (
          <div className="sl-state gd-state">
            <ErrorState
              title="Couldn't load this page"
              action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
            >
              Check your connection and try again.
              {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
            </ErrorState>
          </div>
        )}
        {ready && <Ready {...props} topics={view.topics} phone={phone} />}
      </div>
    </div>
  );
}

function Ready({
  topics,
  topic,
  plate,
  from,
  phone,
  onTopic,
  onBack,
}: GuidePageProps & { topics: readonly GuideTopic[]; phone: boolean }) {
  const smooth = useEffectiveMotion() === "full";
  const ids = useMemo(() => topics.map((t) => t.id), [topics]);
  const top = ids[0] ?? "";
  const asked = ids.includes(topic) ? topic : top;
  const { current, go } = useCurrent(ids, asked);
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<{ id: string; words: string }>();
  const [open, setOpen] = useState(false);
  const plated = from !== undefined && plate !== undefined && ids.includes(plate);
  const faint = useFaint(plated);

  // The address leads (a link, an info icon, Back and Forward) and follows (scrolling). What this
  // page wrote into it itself needs no jump.
  const written = useRef<string>(undefined);
  useEffect(() => {
    if (written.current === topic) return;
    const arrived = written.current === undefined;
    written.current = topic;
    if (arrived && !ids.includes(topic)) return; // the top, where the page opens anyway
    go(asked, false);
    if (!arrived || plated) focusTopic(asked);
  }, [topic, asked, ids, go, plated]);
  useEffect(() => {
    if (current === written.current) return;
    if (current === top && !ids.includes(written.current ?? "")) return;
    const timer = window.setTimeout(() => {
      written.current = current;
      onTopic(current);
    }, 200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [current, top, ids, onTopic]);

  const choose = (id: string, words?: string) => {
    setFound(words === undefined ? undefined : { id, words });
    const inSheet = open;
    setOpen(false);
    if (id !== written.current) {
      written.current = id;
      onTopic(id, true);
    }
    go(id, smooth && !inSheet);
    focusTopic(id);
  };
  const list = (
    <Topics
      topics={topics}
      current={current}
      typed={typed}
      onTyped={(next) => {
        setTyped(next);
        setFound(undefined);
      }}
      onChoose={choose}
    />
  );
  const name = topics.find((t) => t.id === current)?.name;
  return (
    <>
      <div className={cx("gd-columns", faint && "gd-faint")}>
        {phone ? (
          <TopicsButton
            name={name ?? ""}
            onPress={() => {
              setOpen(true);
            }}
          />
        ) : (
          <Side current={current}>{list}</Side>
        )}
        <div className="gd-topics">
          {topics.map((t) => (
            <Topic
              key={t.id}
              topic={t}
              words={found?.id === t.id ? found.words : ""}
              from={plated && plate === t.id ? from : undefined}
              onBack={onBack}
            />
          ))}
        </div>
      </div>
      {phone && (
        <Sheet isOpen={open} onOpenChange={setOpen} title="Topics" className="gd-sheet">
          {list}
        </Sheet>
      )}
    </>
  );
}

/** Around the plate the other topics are faint until he moves (4B, 7). */
function useFaint(plated: boolean): boolean {
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (!plated || moved) return;
    const move = () => {
      setMoved(true);
    };
    const moves = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    for (const e of moves) window.addEventListener(e, move, { passive: true });
    return () => {
      for (const e of moves) window.removeEventListener(e, move);
    };
  }, [plated, moved]);
  return plated && !moved;
}

/** The list at the side: it stays in sight, and in a low window it scrolls by itself. */
function Side({ current, children }: { current: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const side = root.current;
    const row = side?.querySelector<HTMLElement>("[aria-current]");
    if (side === null || !row) return;
    const box = side.getBoundingClientRect();
    const at = row.getBoundingClientRect();
    if (at.bottom > box.bottom) side.scrollTop += at.bottom - box.bottom;
    else if (at.top < box.top) side.scrollTop += at.top - box.top;
  }, [current]);
  return (
    <div ref={root} className="gd-side">
      {children}
    </div>
  );
}

/** The phone's way to the topics: it says which one he is at and stays on top. */
function TopicsButton({ name, onPress }: { name: string; onPress: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const look = () => {
      const bar = root.current;
      if (bar === null) return;
      const top = Number.parseFloat(getComputedStyle(bar).top);
      setStuck(window.scrollY > 0 && bar.getBoundingClientRect().top <= top + 1);
    };
    window.addEventListener("scroll", look, { passive: true });
    return () => {
      window.removeEventListener("scroll", look);
    };
  }, []);
  return (
    <div ref={root} className={cx("gd-bar", stuck && "gd-stuck")}>
      <button type="button" aria-haspopup="dialog" onClick={onPress}>
        <span>
          <span className="sr-only">Topics:</span> {name}
        </span>
        <Icon name="chevron-down" />
      </button>
    </div>
  );
}

function Topic({
  topic,
  words,
  from,
  onBack,
}: {
  topic: GuideTopic;
  /** What was searched for, when a result led here. */
  words: string;
  from?: CameFrom;
  onBack: () => void;
}) {
  const heading = `gd-h-${topic.id}`;
  return (
    <section aria-labelledby={heading} className={cx("gd-topic", from !== undefined && "gd-plate")}>
      <div className="gd-topic-in">
        <h2 id={heading} tabIndex={-1}>
          <Pieces pieces={cut(topic.name, wordsOf(words))} />
        </h2>
        {topic.about !== undefined && <p className="gd-about">{topic.about}</p>}
        {topic.waiting !== undefined && <p className="gd-no-example">{topic.waiting}</p>}
        {topic.drawing !== undefined && <TopicDrawing topic={topic.id} drawing={topic.drawing} />}
        {topic.lines.map((line, i) => (
          <p key={line} className="gd-maths">
            {sumLine(line)}
            {i === 0 && topic.score !== undefined && (
              <>
                {" "}
                <ScoreChip score={topic.score} />
              </>
            )}
          </p>
        ))}
        <p className="gd-words">
          <Pieces pieces={cut(topic.sentences.join(" "), wordsOf(words))} />
        </p>
        {from !== undefined && (
          <div className="gd-back">
            <Button variant="secondary" onPress={onBack}>
              <Icon name="chevron-left" size={20} />
              {`Back to ${from.name}`}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

/** What is coming, in its own shape. */
function Waiting({ phone }: { phone: boolean }) {
  return (
    <Loading>
      <div className="gd-columns">
        {phone ? (
          <Skeleton className="gd-wait-bar" />
        ) : (
          <div>
            <Skeleton className="gd-wait-bar" />
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} className="gd-wait-row" />
            ))}
          </div>
        )}
        <div>
          {["one", "two"].map((key) => (
            <div key={key} className="gd-wait-topic">
              <Skeleton className="gd-wait-name" />
              <Skeleton className="gd-wait-drawing" />
              <Skeleton className="gd-wait-words" />
            </div>
          ))}
        </div>
      </div>
    </Loading>
  );
}
