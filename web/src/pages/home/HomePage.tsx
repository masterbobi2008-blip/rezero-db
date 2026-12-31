import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import type { HomeView } from "../../api/client";
import { homeQuery } from "../../api/queries";
import { CoverPicture } from "../../components/CoverPicture";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { InfoIconLater } from "../../components/InfoIconLater";
import { Loading } from "../../components/Skeleton";
import { formatCount, formatLongDate, formatWhole } from "../../format/format";
import { AsOf } from "../../outbox/AsOf";
import { WaitingChip } from "../../outbox/WaitingChip";
import { Motes } from "../../scenes/Motes";
import { SceneStage } from "../../scenes/SceneStage";
import { defaultScene, scenes, type SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Bar } from "./Bar";
import { OrbSpring, Spine, SpringSpine } from "./Spines";
import { step } from "./step";
import "./home.css";

type Item = NonNullable<HomeView["current"]>;

/** 03, "Greeting": gen 1's words, by Sofia time (the API decides which). */
export const greetings: Record<HomeView["greeting"], string> = {
  morning: "Good morning, Bobi",
  afternoon: "Good afternoon, Bobi",
  evening: "Good evening, Bobi",
  late: "Up late, Bobi?",
};

export interface HomePageProps {
  scene: SceneKey;
  status: "loading" | "ready" | "failed";
  view: HomeView | undefined;
  /** The server can't be reached: the banner shows, and a kept copy (if any) is what is drawn. */
  offline: boolean;
  /** When the copy being shown was made; undefined when it is live. */
  asOf: string | undefined;
  /** The API's own error ID when it answered with a problem (it is already in the log). */
  errorId: string | undefined;
  /** The version for the quiet developer line. */
  version: string | undefined;
  onRetry: () => void;
}

/**
 * Home (phase 29, from Bobi's picks in `docs/design/concept-3-picks.md`): a painted scene with
 * the greeting, the day number and the date, over a calm deck whose colours belong to the scene.
 * Every number and word comes from the API (`GET /views/home`); this page only shows them. The
 * scene always draws, because it needs no data; the deck shows skeletons while loading, an
 * error with a way to try again, or the kept copy "as of …" when the server can't be reached.
 */
export function HomePage(props: HomePageProps) {
  const { scene, status, view, offline } = props;
  const info = scenes[scene];
  const ready = status === "ready" && view !== undefined;
  // In the installed app on a phone the scene runs behind the camera cut-out: no top bar.
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  return (
    <div className={installed ? "hm-page hm-installed" : "hm-page"}>
      <section aria-labelledby="hm-day" className="hm-top" data-ink={info.ink}>
        <SceneStage scene={scene} />
        <Motes season={info.season} />
        <div className="hm-hero">
          <div className="hm-hero-block">
            {ready ? <Hero view={view} /> : <HeroPending status={status} />}
          </div>
        </div>
      </section>

      <div className="hm-deck">
        <div className="hm-wrap">
          <div className="hm-notes">
            <OfflineBanner force={offline} />
            {props.asOf !== undefined && <AsOf queryKey={homeQuery.queryKey} />}
            <WaitingChip />
          </div>
          {ready ? (
            <>
              <div className="hm-row">
                <NowReading item={view.current} scene={scene} />
                <Week week={view.week} />
              </div>
              <div className="hm-row">
                <Shelf shelf={view.shelf} />
                <UpNext item={view.upNext} />
              </div>
            </>
          ) : status === "failed" ? (
            <Failed {...props} />
          ) : (
            <Pending />
          )}
          <AboutLine version={props.version} />
        </div>
      </div>
    </div>
  );
}

// --- The hero ------------------------------------------------------------------------

function Hero({ view }: { view: HomeView }) {
  return (
    <>
      <p className="hm-greeting hm-hero-in" style={step(0)}>
        {greetings[view.greeting]}
      </p>
      <div className="hm-day-row">
        <h1 id="hm-day" className="hm-day hm-hero-in hm-hero-in--big" style={step(1)}>
          <Link to="/journey" className="hm-day-link">
            <span className="hm-day-num" aria-hidden="true">
              {formatWhole(view.journeyDay)}
            </span>
            <span className="hm-day-words" aria-hidden="true">
              <span>{view.journeyDay === 1 ? "day into" : "days into"}</span>
              <span>your journey</span>
            </span>
            <span className="sr-only">{formatCount(view.journeyDay, "day")} into your journey</span>
          </Link>
        </h1>
        {view.info !== undefined && (
          <InfoIconLater info={view.info} from="home" className="hm-day-info" />
        )}
      </div>
      <p className="hm-date hm-hero-in" style={step(2)}>
        {formatLongDate(view.today)}
      </p>
    </>
  );
}

/** While the hero's words are coming, or couldn't come: the same frame, with no words. */
function HeroPending({ status }: { status: "loading" | "ready" | "failed" }) {
  return (
    <>
      <h1 id="hm-day" className="sr-only">
        Home
      </h1>
      {status === "loading" && (
        <div className="hm-hero-skel" aria-hidden="true">
          <span className="hm-bone hm-bone--greeting" />
          <span className="hm-bone hm-bone--day" />
          <span className="hm-bone hm-bone--date" />
        </div>
      )}
    </>
  );
}

// --- Loading and failing ----------------------------------------------------------------

function Pending() {
  return (
    <Loading label="Loading Home…">
      <div className="hm-row" aria-hidden="true">
        <div className="hm-now hm-bones">
          <span className="hm-bone hm-bone--label" />
          <span className="hm-bone hm-bone--title" />
          <span className="hm-bone hm-bone--line" />
          <span className="hm-bone hm-bone--bar" />
        </div>
        <div className="hm-week-section hm-bones">
          <span className="hm-bone hm-bone--label" />
          <span className="hm-bone hm-bone--line" />
          <span className="hm-bone hm-bone--orbs" />
        </div>
      </div>
      <div className="hm-row" aria-hidden="true">
        <div className="hm-bones">
          <span className="hm-bone hm-bone--label" />
          <span className="hm-bone hm-bone--shelf" />
        </div>
        <div className="hm-next-section hm-bones">
          <span className="hm-bone hm-bone--label" />
          <span className="hm-bone hm-bone--line" />
        </div>
      </div>
    </Loading>
  );
}

function Failed({ offline, errorId, onRetry }: HomePageProps) {
  return (
    <div className="hm-failed">
      {offline ? (
        <ErrorState
          title="Home isn’t on this device yet"
          action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
        >
          Open Home once while you’re online, and it will open here without a connection.
        </ErrorState>
      ) : (
        <ErrorState
          title="Couldn’t load Home"
          action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
        >
          Check your connection and try again.
        </ErrorState>
      )}
      {errorId !== undefined && <p className="hm-error-id">Error ID: {errorId}</p>}
    </div>
  );
}

// --- Now reading: a bar that fills with spirit colours ------------------------------------

function NowReading({ item, scene }: { item: HomeView["current"]; scene: SceneKey }) {
  return (
    <section aria-labelledby="hm-now" className="hm-now hm-reveal" style={step(0)}>
      <h2 id="hm-now" className="hm-eyebrow">
        Now reading
      </h2>
      {item === undefined ? (
        <div className="hm-now-grid hm-now-grid--empty">
          <p className="hm-title hm-now-title">Nothing started yet. The first page is waiting.</p>
          <LogReading scene={scene} />
        </div>
      ) : (
        <ItemBody item={item} scene={scene} />
      )}
    </section>
  );
}

function ItemBody({ item, scene }: { item: Item; scene: SceneKey }) {
  const p = item.progress;
  return (
    <div className="hm-now-grid">
      <Cover item={item} className="hm-now-cover" />
      <div className="hm-now-title">
        <h3 className="hm-title">{item.title}</h3>
        <p className="hm-muted">{item.kindLine}</p>
      </div>

      <Bar done={p.pagesDone} total={p.textPages} />

      <div className="hm-now-stats">
        <p className="hm-stat">{item.pagesLine}</p>
        {item.chapterLine !== undefined && <p className="hm-note">{item.chapterLine}</p>}
      </div>

      <LogReading scene={scene} />
    </div>
  );
}

/**
 * A cover: its picture when there is one, a framed blank with a book on it when the rule
 * allows a cover but there is no file, and the API's placeholder words when the rule hides it.
 */
function Cover({ item, className }: { item: Item; className?: string }) {
  return (
    <span
      className={className === undefined ? "hm-cover" : `hm-cover ${className}`}
      aria-hidden="true"
    >
      {item.cover.shown ? (
        <CoverPicture src={item.cover.image} fallback={<Icon name="reading" size={22} />} />
      ) : (
        (item.cover.placeholder ?? "")
      )}
    </span>
  );
}

/** Log reading: the pill opens the page, whose Save and Cancel bring you back here. */
function LogReading({ scene }: { scene: SceneKey }) {
  const back = scene === defaultScene ? "/" : `/?scene=${scene}`;
  return (
    <div className="hm-log">
      <Link
        to="/log"
        search={{ from: back, scene: scene === defaultScene ? undefined : scene }}
        className="hm-pill"
      >
        Log reading
      </Link>
    </div>
  );
}

// --- This week: one spirit for each weekday ---------------------------------------------

function Week({ week }: { week: HomeView["week"] }) {
  return (
    <section aria-labelledby="hm-week" className="hm-week-section hm-reveal" style={step(1)}>
      <h2 id="hm-week" className="hm-eyebrow">
        This week
      </h2>
      <p className="hm-heading">{week.line}</p>
      <ol className="hm-week">
        {week.days.map((d, i) => {
          const kind = d.pages > 0 ? "read" : d.future ? "future" : "none";
          return (
            <li key={d.date} className="hm-weekday" aria-current={d.today ? "date" : undefined}>
              <OrbSpring>
                <span
                  className={`hm-orb hm-orb--${kind}${d.today ? " hm-orb--today" : ""}`}
                  style={{ "--i": i, "--b": i } as CSSProperties}
                  aria-hidden="true"
                />
              </OrbSpring>
              <span className="hm-weekday-count" aria-hidden="true">
                {d.count}
              </span>
              <span className="hm-weekday-name" aria-hidden="true">
                {d.short}
              </span>
              <span className="sr-only">{d.label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// --- The shelf: the newest spines --------------------------------------------------------

function Shelf({ shelf }: { shelf: HomeView["shelf"] }) {
  const { recent, reading } = shelf;
  // A volume not reached shows nothing at all: no gap, no count. A side story stands here only
  // while it is read. How many of the newest volumes fit is the stylesheet's (`home.css`).
  const empty = recent.length === 0 && reading === undefined;
  return (
    <section aria-labelledby="hm-shelf" className="hm-shelf-section hm-reveal" style={step(2)}>
      <h2 id="hm-shelf" className="hm-eyebrow">
        Your shelf
      </h2>
      <div className="hm-shelf-case">
        <ol className="hm-shelf">
          {recent.map((v, i) => (
            <li key={v.number} className="hm-spine-in" style={step(i)}>
              <Link
                to="/volumes/$number"
                params={{ number: String(v.number) }}
                className="hm-spine-hit"
                aria-label={v.label}
              >
                <SpringSpine>
                  <Spine volume={v.number} image={v.image} />
                </SpringSpine>
              </Link>
            </li>
          ))}
          {reading !== undefined && (
            <li className="hm-spine-in" style={step(recent.length)}>
              <span role="img" aria-label={reading.label}>
                <Spine volume={reading.number} now image={reading.image} text={reading.text} />
              </span>
              <span className="hm-reading-tag" aria-hidden="true">
                Reading now
              </span>
            </li>
          )}
        </ol>
      </div>
      <p className="hm-muted hm-shelf-count">
        {empty ? "Your first finished volume will stand here." : shelf.line}
      </p>
    </section>
  );
}

// --- Up next ---------------------------------------------------------------------------------

function UpNext({ item }: { item: HomeView["upNext"] }) {
  return (
    <section aria-labelledby="hm-next" className="hm-next-section hm-reveal" style={step(3)}>
      <h2 id="hm-next" className="hm-eyebrow">
        Up next
      </h2>
      {item === undefined ? (
        <p className="hm-heading">Nothing queued.</p>
      ) : (
        <div className="hm-next">
          <Cover item={item} />
          <div>
            <p className="hm-next-title">{item.title}</p>
            <p className="hm-muted">{item.lengthLine}</p>
          </div>
        </div>
      )}
    </section>
  );
}

// --- The quiet line at the bottom -----------------------------------------------------------

function AboutLine({ version }: { version: string | undefined }) {
  return (
    <p className="hm-about">
      {version !== undefined ? `Version ${version} · ` : ""}
      <a href="/whats-new">What’s new</a>
      {" · "}
      <a href="/golden">Golden checks</a>
      {" · "}
      <a href="/dev/tokens">Design tokens</a>
      {" · "}
      <a href="/dev/components">Components</a>
    </p>
  );
}
