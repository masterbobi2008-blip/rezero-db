import { useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { JourneyView } from "../../api/calls";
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
import { SectionTabs } from "../../shell/SectionTabs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import "../side-content/side-content.css";
import { DayPopover, DaySheet } from "./DayWindow";
import { glideTo } from "./glide";
import { Key, Lines } from "./Lines";
import { ArcPanel, DayNumbers, SidePanel, VolumePanel, type BlockPanelProps } from "./Panels";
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
  /** The day whose window the address asks for. */
  day: number | undefined;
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
        <SectionTabs section="reading" />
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
            <Opened
              view={view}
              asked={props.open}
              askedDay={props.day}
              phone={phone}
              motionFull={motion === "full"}
            />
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
      <div className="soft-shade soft-shade-tabs jn-big">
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

/** What is open on the page, as the address says it. */
export interface JourneySearch {
  scene?: string;
  /** An arc, a volume or side stories: "arc-2", "volume-5", "after-6". */
  open?: string;
  /** The day whose window is open. */
  day?: number;
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The day's window was opened from this page, so closing it is a step back. */
    dayOpened?: boolean;
  }
}

/** The picture, and under it what is open: his arc on arrival, else what was pressed. */
function Opened({
  view,
  asked,
  askedDay,
  phone,
  motionFull,
}: {
  view: JourneyView;
  asked: string | undefined;
  askedDay: number | undefined;
  phone: boolean;
  motionFull: boolean;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const wide = !useMediaQuery("(max-width: 1000px)");
  const panel = useRef<HTMLDivElement>(null);
  const [numbersOpen, setNumbersOpen] = useState(false);
  // Where the open window hangs: from the picture, or from the enlarged days.
  const [fromPicture, setFromPicture] = useState(true);

  const own = view.arcs.find((arc) => arc.current) ?? view.arcs.at(-1);
  const blocks = view.arcs.flatMap((arc) => arc.blocks);
  const block = blocks.find((b) => b.id === asked);
  const arc = block === undefined ? (view.arcs.find((a) => a.id === asked) ?? own) : undefined;
  const openId = block?.id ?? arc?.id ?? "";
  const shown = useRef(openId);

  const days = view.arcs.flatMap((a) => a.days);
  const place = days.findIndex((d) => d.day === askedDay);
  const day = view.started ? days[place] : undefined;
  const inPicture = wide && (fromPicture || block === undefined);

  // Something else was opened: the page glides down just enough to show it.
  useEffect(() => {
    if (shown.current === openId) return;
    shown.current = openId;
    if (panel.current !== null) glideTo(panel.current, motionFull);
  }, [openId, motionFull]);

  const go = (next: JourneySearch, replace = false, dayOpened = false) => {
    void navigate({
      to: "/journey",
      search: (was) => ({ scene: was.scene, open: asked, ...next }),
      replace,
      resetScroll: false,
      state: { dayOpened },
    });
  };
  const open = (id: string) => {
    // Pressing what is open again brings his own arc back.
    const next = id === openId || id === own?.id ? undefined : id;
    if (next !== asked || day !== undefined) go({ open: next });
  };
  const close = () => {
    if (router.state.location.state.dayOpened === true) router.history.back();
    else go({}, true);
  };
  const pick = (next: number, picture: boolean) => {
    if (day?.day === next) {
      close();
      return;
    }
    setFromPicture(picture);
    // From day to day the step is replaced, so Back closes the window.
    if (day === undefined) go({ day: next }, false, true);
    else step(next);
  };
  const step = (next: number) => {
    // Past the enlarged days the window moves up to the picture.
    if (block !== undefined && !block.panel.days.some((d) => d.day === next)) setFromPicture(true);
    go({ day: next }, true, router.state.location.state.dayOpened === true);
  };
  const anchor = useCallback(
    () =>
      document.querySelector(
        inPicture ? ".jn-mark" : `.jn-big-day[data-day="${String(askedDay)}"]`,
      ) ?? document.querySelector(".jn-mark"),
    [inPicture, askedDay],
  );

  const back = asked !== undefined && openId !== own?.id;
  useEffect(() => {
    if (!back && day === undefined) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (day !== undefined) close();
      else go({ open: undefined });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  });

  const title = block?.panel.title ?? arc?.panel.title;
  const numbers = block?.panel.numbers ?? arc?.panel.numbers;
  const marked = day !== undefined && !inPicture ? day.day : undefined;
  const beside = {
    before: days[place - 1],
    after: days[place + 1],
    onStep: step,
    onClose: close,
  };
  return (
    <>
      <div style={{ "--jn-n": days.at(-1)?.day ?? 1 } as CSSProperties}>
        <Lines
          view={view}
          open={openId}
          wide={wide}
          marked={inPicture ? day?.day : undefined}
          onOpen={open}
          onDay={(next) => {
            pick(next, true);
          }}
        />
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
        {view.started && arc !== undefined && <ArcPanel key={arc.id} arc={arc} />}
        {block !== undefined && (
          <BlockPanel
            key={block.id}
            block={block}
            wide={wide}
            phone={phone}
            marked={marked}
            onDay={(next) => {
              pick(next, false);
            }}
          />
        )}
        {view.started && numbers !== undefined && (
          <DayNumbers
            numbers={numbers}
            open={numbersOpen}
            onToggle={() => {
              setNumbersOpen(!numbersOpen);
            }}
          />
        )}
      </div>
      <p role="status" className="sr-only">
        {asked !== undefined && title}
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
      {day !== undefined &&
        (wide ? (
          <DayPopover day={day} anchor={anchor} motionFull={motionFull} {...beside} />
        ) : (
          <DaySheet day={day} {...beside} />
        ))}
    </>
  );
}

function BlockPanel(props: BlockPanelProps) {
  return props.block.kind === "volume" ? <VolumePanel {...props} /> : <SidePanel {...props} />;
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
