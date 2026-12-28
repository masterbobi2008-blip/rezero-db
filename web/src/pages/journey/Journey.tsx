import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { JourneyView, Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { formatAsOf } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import "../side-content/side-content.css";
import { glideTo } from "./glide";
import { Key, Lines } from "./Lines";
import { InNumbers } from "./Table";
import { hasOpened, markOpened } from "./visit";
import "./journey.css";

// Journey (phase 49, Bobi's picks in docs/design/journey-picks.md): the day number, one picture
// with a line per arc, and under it what is open. Every number, word and place comes ready.

/** How long the full opening lasts; after it (or at the first press) nothing is held back. */
const openingTime = 3200;

export interface JourneyProps {
  scene: SceneKey;
  /** What the address asks to have open; his own arc without it. */
  open: string | undefined;
  status: "ready" | "loading" | "failed";
  view: JourneyView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  onRetry: () => void;
}

export function JourneyPage(props: JourneyProps) {
  const { scene, status, view, offline, asOf, errorId, onRetry } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const [opening, setOpening] = useState<"full" | "quick" | "done">(() =>
    hasOpened() ? "quick" : "full",
  );
  const ready = status === "ready" && view !== undefined;

  useEffect(() => {
    if (!ready || opening === "done") return;
    markOpened();
    const end = () => {
      setOpening("done");
    };
    const timer = window.setTimeout(end, openingTime);
    const ends = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const e of ends) window.addEventListener(e, end, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of ends) window.removeEventListener(e, end);
    };
  }, [ready, opening]);

  return (
    <div
      className={cx(
        "lg-page sl-page jn-page",
        installed && "sl-installed",
        opening !== "done" && motion !== "off" && `jn-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap jn-wrap">
        {offline && (
          <OfflineBanner force className="jn-offline">
            You’re offline. This is the copy saved on this device.
          </OfflineBanner>
        )}
        {status === "loading" && <Waiting />}
        {status === "failed" && (
          <>
            <h1 className="sr-only">Journey</h1>
            <div className="sl-state">
              <ErrorState
                title="Couldn't load your journey"
                action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
              >
                Check your connection and try again.
                {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
              </ErrorState>
            </div>
          </>
        )}
        {ready && (
          <>
            <Top view={view} asOf={asOf} />
            <Opened view={view} asked={props.open} motionFull={motion === "full"} />
          </>
        )}
      </div>
    </div>
  );
}

/** The day number, big, and its two lines. */
function Top({ view, asOf }: { view: JourneyView; asOf: string | undefined }) {
  return (
    <header className="jn-top">
      <div className="sl-head-text jn-big">
        <span aria-hidden="true" className="jn-number">
          {view.day}
        </span>
        <div>
          <h1>
            <span className="sr-only">{view.title}</span>
            <span aria-hidden="true">Day of your journey</span>
          </h1>
          <p>
            <span className="jn-wide">{view.line}</span>
            <span className="jn-short">{view.shortLine}</span>
          </p>
        </div>
      </div>
      {asOf !== undefined && (
        <p className="sl-asof jn-asof">
          <Icon name="history" size={16} />
          {formatAsOf(asOf)}
        </p>
      )}
    </header>
  );
}

/** The picture, and under it what is open: his arc on arrival, else what was pressed. */
function Opened({
  view,
  asked,
  motionFull,
}: {
  view: JourneyView;
  asked: string | undefined;
  motionFull: boolean;
}) {
  const navigate = useNavigate();
  const panel = useRef<HTMLDivElement>(null);
  const own = view.arcs.find((arc) => arc.current) ?? view.arcs.at(-1);
  const arc = view.arcs.find((a) => a.id === asked) ?? own;
  const openId = arc?.id ?? "";
  const shown = useRef(openId);

  // Something else was opened: said aloud by its heading, and the page glides down to it.
  useEffect(() => {
    if (shown.current === openId) return;
    shown.current = openId;
    if (panel.current !== null) glideTo(panel.current, motionFull);
  }, [openId, motionFull]);

  const open = (id: string) => {
    // Pressing what is open again brings his own arc back.
    const next = id === openId || id === own?.id ? undefined : id;
    if (next === asked) return;
    void navigate({
      to: "/journey",
      search: (was) => ({ ...was, open: next }),
      resetScroll: false,
    });
  };

  const back = asked !== undefined && openId !== own?.id;
  useEffect(() => {
    if (!back) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      void navigate({
        to: "/journey",
        search: (was) => ({ ...was, open: undefined }),
        resetScroll: false,
      });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [back, navigate]);

  return (
    <>
      <div style={{ "--jn-n": view.arcs.at(-1)?.days.at(-1)?.day ?? 1 } as CSSProperties}>
        <Lines view={view} open={openId} onOpen={open} />
      </div>
      {view.started && <Key />}
      <div ref={panel} className="jn-panel" data-rise="">
        {!view.started && (
          <section className="jn-empty">
            <h2>Nothing read yet</h2>
            <p>Your first session draws the first day.</p>
            <Button
              variant="primary"
              onPress={() => void navigate({ to: "/log", search: { from: "/journey" } })}
            >
              <Icon name="plus" size={20} />
              Log reading
            </Button>
          </section>
        )}
        {view.started && arc !== undefined && <ArcPanel key={arc.id} panel={arc.panel} />}
      </div>
      <p role="status" className="sr-only">
        {asked !== undefined && arc?.panel.title}
      </p>
      {view.started && (
        <InNumbers
          rows={view.rows}
          onOpen={(id) => {
            window.scrollTo({ top: 0, behavior: motionFull ? "smooth" : "auto" });
            if (id !== openId) open(id);
          }}
        />
      )}
    </>
  );
}

/** An opened arc: its dates and length, and how its days were spent, as one bar. */
function ArcPanel({ panel }: { panel: Schemas["JourneyArcPanel"] }) {
  return (
    <section className="jn-arc" aria-labelledby="jn-open">
      <div>
        <h2 id="jn-open">{panel.title}</h2>
        <p className="jn-panel-dates">{panel.dates}</p>
        <p className="jn-panel-line">{panel.line}</p>
      </div>
      <div>
        <div aria-hidden="true" className="jn-bar">
          {panel.pieces.map((piece) => (
            <i
              key={piece.kind}
              data-kind={piece.kind}
              style={{ "--share": piece.days } as CSSProperties}
            />
          ))}
        </div>
        <ul className="jn-bar-words">
          {panel.pieces.map((piece) => (
            <li
              key={piece.kind}
              data-kind={piece.kind}
              style={{ "--share": piece.days } as CSSProperties}
            >
              {piece.words}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Before the answer has come: the number, three lines and the opened part. */
function Waiting() {
  return (
    <>
      <h1 className="sr-only">Journey</h1>
      <Loading>
        <div className="jn-waiting">
          <div className="jn-waiting-top">
            <Skeleton className="jn-waiting-number" />
            <Skeleton className="jn-waiting-line" />
          </div>
          {["11%", "27%", "76%"].map((width) => (
            <div key={width} className="jn-waiting-arc">
              <Skeleton className="jn-waiting-name" />
              <div style={{ width }}>
                <Skeleton className="jn-waiting-days" />
              </div>
            </div>
          ))}
          <Skeleton className="jn-waiting-title" />
          <Skeleton className="jn-waiting-bar" />
        </div>
      </Loading>
    </>
  );
}
