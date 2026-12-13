import { Link } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import type { HomeView } from "../../api/client";
import {
  formatCount,
  formatLongDate,
  formatNearDate,
  formatWeekday,
  formatWhole,
} from "../../format/format";
import { sampleKeys, sampleLabels, type SampleKey } from "../concepts/sample";
import { step } from "../concepts/step";
import { greetings } from "../Home";
import { Motes } from "./Motes";
import { SceneStage } from "./SceneStage";
import { scenes, spiritSearch, type SceneKey } from "./scenes";
import { OrbSpring, Spine, SpringSpine } from "./shared";

type Item = NonNullable<HomeView["current"]>;

/** How many finished volumes the shelf shows (the last ones). */
const shelfSize = 5;

/**
 * Design concept 3, "spirit lights through the year": Home as a painted scene
 * (one of twelve, chosen in the header) over a calm, dark deck whose colours
 * belong to the scene. The first screen is the scene with the greeting, the day
 * number and the date; below it, what you're reading as a bar that fills with
 * spirit colours, the week as seven small spirits, the shelf as spines on a
 * plank, what's next. The season's particles stay inside the scene. It draws a
 * HomeView (the contract's shape) and works no number out: the bar, its glow
 * and its sparkles are scaled by the browser's own CSS from the two numbers
 * the API sent.
 */
export function SpiritHome({
  view,
  sample,
  scene,
  onSample,
}: {
  view: HomeView;
  sample: SampleKey;
  scene: SceneKey;
  onSample: (key: SampleKey) => void;
}) {
  const info = scenes[scene];
  const search = spiritSearch(sample, scene);
  return (
    <div>
      <section aria-labelledby="sp-day" className="sp-top" data-ink={info.ink}>
        <SceneStage scene={scene} />
        <Motes season={info.season} />
        {/* The greeting follows the scene's time of day: for now the scene is
            chosen by hand, later it will follow Sofia's clock. */}
        <div className="sp-hero">
          <div className="sp-hero-block">
            <p className="sp-greeting sp-hero-in" style={step(0)}>
              {greetings[info.greeting]}
            </p>
            <h1 id="sp-day" className="sp-day sp-hero-in sp-hero-in--big" style={step(1)}>
              <Link
                to="/concept/3/journey"
                search={search}
                viewTransition={{ types: ["spirit-in"] }}
                className="sp-day-link"
              >
                <span className="sp-day-num" aria-hidden="true">
                  {formatWhole(view.journeyDay)}
                </span>
                <span className="sp-day-words" aria-hidden="true">
                  <span>{view.journeyDay === 1 ? "day into" : "days into"}</span>
                  <span>your journey</span>
                </span>
                <span className="sr-only">
                  {formatCount(view.journeyDay, "day")} into your journey
                </span>
              </Link>
            </h1>
            <p className="sp-date sp-hero-in" style={step(2)}>
              {formatLongDate(view.today)}
            </p>
          </div>
        </div>
      </section>

      {/* Keyed by the sample, so choosing another one plays the entrance again. */}
      <div key={sample} className="sp-deck">
        <div className="sp-wrap">
          <div className="sp-row">
            <NowReading item={view.current} />
            <Week week={view.week} today={view.today} />
          </div>
          <div className="sp-row">
            <Shelf view={view} search={search} />
            <UpNext item={view.upNext} />
          </div>
          <SampleSwitch sample={sample} onSample={onSample} />
        </div>
      </div>
    </div>
  );
}

// --- Now reading: a bar that fills with spirit colours --------------------------

function NowReading({ item }: { item: HomeView["current"] }) {
  return (
    <section aria-labelledby="sp-now" className="sp-now sp-reveal" style={step(0)}>
      <h2 id="sp-now" className="sp-eyebrow">
        Now reading
      </h2>
      {item === undefined ? (
        <div className="sp-now-grid sp-now-grid--empty">
          <p className="sp-title sp-now-title">Nothing started yet. The first page is waiting.</p>
          <LogReading />
        </div>
      ) : (
        <ItemBody item={item} />
      )}
    </section>
  );
}

function ItemBody({ item }: { item: Item }) {
  const p = item.progress;
  const kind = item.kind === "story" ? "Side story" : "Main volume";
  const known = p.textPages > 0;
  return (
    <div className="sp-now-grid">
      <span className="sp-cover sp-now-cover" aria-hidden="true">
        {item.cover.placeholder}
      </span>
      <div className="sp-now-title">
        <h3 className="sp-title">{item.title}</h3>
        <p className="sp-muted">
          {kind}
          {item.placement !== undefined && `, after Volume ${formatWhole(item.placement)}`}
        </p>
      </div>

      <Bar done={p.pagesDone} total={p.textPages} />

      <div className="sp-now-stats">
        <p className="sp-stat">
          {known
            ? `${formatWhole(p.pagesDone)} of ${formatWhole(p.textPages)} pages`
            : `${formatCount(p.pagesDone, "page")} read`}
        </p>
        {item.chapterLine !== undefined && <p className="sp-note">{item.chapterLine}</p>}
      </div>

      <LogReading />
    </div>
  );
}

/**
 * The progress bar: a track, a fill running through the seven spirit colours
 * along the whole track (so the later colours only show as you get further),
 * and a cover that slides off it. Everything that depends on how far you've
 * read (brightness, the glow at the tip, the sparkles near the end) is scaled
 * by CSS from the two numbers; React only passes them on. A total of 0 draws
 * an empty bar.
 */
function Bar({ done, total }: { done: number; total: number }) {
  if (total <= 0) {
    return (
      <div className="sp-bar" aria-hidden="true">
        <span className="sp-bar-track" />
      </div>
    );
  }
  return (
    <div
      className="sp-bar"
      style={{ "--done": done, "--total": total } as CSSProperties}
      role="progressbar"
      aria-label="Pages read"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <span className="sp-bar-track" aria-hidden="true">
        <span className="sp-bar-fill" />
        <span className="sp-bar-sheen" />
        <span className="sp-bar-cover" />
      </span>
      <span className="sp-bar-head" aria-hidden="true">
        <span className="sp-bar-glow" />
        <span className="sp-bar-core" />
        <span className="sp-bar-sparks">
          <i />
          <i />
          <i />
        </span>
      </span>
    </div>
  );
}

/** A stand-in: logging pages comes with the reading pages. */
function LogReading() {
  const [pressed, setPressed] = useState(false);
  return (
    <div className="sp-log">
      <button
        type="button"
        className="sp-pill"
        onClick={() => {
          setPressed(true);
        }}
      >
        Log reading
      </button>
      {pressed && (
        <p role="status" className="sp-muted mt-3 text-sm">
          A stand-in for the design: logging pages comes with the reading pages.
        </p>
      )}
    </div>
  );
}

// --- This week: one spirit for each weekday ---------------------------------------

function Week({ week, today }: { week: HomeView["week"]; today: string }) {
  let summary = "";
  if (week.pagesToday > 0) summary = `${formatCount(week.pagesToday, "page")} today`;
  else if (week.lastReadingDate === undefined) summary = "No pages logged yet";
  else if (week.daysSinceLastReading !== undefined && week.daysSinceLastReading > 0)
    summary = `No pages since ${formatNearDate(week.lastReadingDate, today)}, ${formatCount(week.daysSinceLastReading, "day")} ago`;

  return (
    <section aria-labelledby="sp-week" className="sp-week-section sp-reveal" style={step(1)}>
      <h2 id="sp-week" className="sp-eyebrow">
        This week
      </h2>
      <p className="sp-heading">{summary}</p>
      <ol className="sp-week">
        {week.days.map((d, i) => {
          const kind = d.pages > 0 ? "read" : d.future ? "future" : "none";
          const what = d.future
            ? "not yet"
            : d.pages > 0
              ? formatCount(d.pages, "page")
              : "no pages";
          return (
            <li key={d.date} className="sp-weekday" aria-current={d.today ? "date" : undefined}>
              <OrbSpring>
                <span
                  className={`sp-orb sp-orb--${kind}${d.today ? " sp-orb--today" : ""}`}
                  style={{ "--i": i, "--b": i } as CSSProperties}
                  aria-hidden="true"
                />
              </OrbSpring>
              <span className="sp-weekday-count" aria-hidden="true">
                {d.pages > 0 ? formatWhole(d.pages) : d.future ? "" : "–"}
              </span>
              <span className="sp-weekday-name" aria-hidden="true">
                {formatWeekday(d.date, "short")}
              </span>
              <span className="sr-only">
                {formatWeekday(d.date)}
                {d.today ? ", today" : ""}: {what}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// --- The shelf: the last few spines -----------------------------------------------

function Shelf({ view, search }: { view: HomeView; search: ReturnType<typeof spiritSearch> }) {
  const { volumes, completedStories } = view.shelf;
  // The last few finished volumes, and the volume being read (outlined). A
  // volume not reached shows nothing at all: no gap, no count. A side story
  // has no spine yet (its cover isn't settled), so it leaves no trace here.
  const shown = volumes.slice(-shelfSize);
  const reading = view.current?.kind === "volume" ? view.current.volume : undefined;

  return (
    <section aria-labelledby="sp-shelf" className="sp-shelf-section sp-reveal" style={step(2)}>
      <h2 id="sp-shelf" className="sp-eyebrow">
        Your shelf
      </h2>
      <div className="sp-shelf-case">
        <ol className="sp-shelf">
          {shown.map((v, i) => (
            <li key={v.number} className="sp-spine-in" style={step(i)}>
              <Link
                to="/concept/3/volume/$number"
                params={{ number: String(v.number) }}
                search={search}
                viewTransition={{ types: ["spirit-in"] }}
                className="sp-spine-hit"
                aria-label={`Volume ${formatWhole(v.number)}, finished in ${formatCount(v.days, "day")}`}
              >
                <SpringSpine>
                  <Spine volume={v.number} named />
                </SpringSpine>
              </Link>
            </li>
          ))}
          {reading !== undefined && (
            <li className="sp-spine-in" style={step(shown.length)}>
              <span role="img" aria-label={`Volume ${formatWhole(reading)}, reading now`}>
                <Spine volume={reading} now />
              </span>
              <span className="sp-reading-tag" aria-hidden="true">
                Reading now
              </span>
            </li>
          )}
        </ol>
      </div>
      <p className="sp-muted sp-shelf-count">
        {formatCount(volumes.length, "volume")} finished ·{" "}
        {formatCount(completedStories, "side story", "side stories")} completed
      </p>
    </section>
  );
}

// --- Up next ------------------------------------------------------------------------

function UpNext({ item }: { item: HomeView["upNext"] }) {
  return (
    <section aria-labelledby="sp-next" className="sp-next-section sp-reveal" style={step(3)}>
      <h2 id="sp-next" className="sp-eyebrow">
        Up next
      </h2>
      {item === undefined ? (
        <p className="sp-heading">Nothing queued.</p>
      ) : (
        <div className="sp-next">
          <span className="sp-cover" aria-hidden="true">
            {item.cover.placeholder}
          </span>
          <div>
            <p className="sp-next-title">{item.title}</p>
            <p className="sp-muted">
              {item.kind === "story" ? "Side story" : "Main volume"}
              {item.progress.textPages > 0 && ` · ${formatCount(item.progress.textPages, "page")}`}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

// --- Which sample to look at ----------------------------------------------------------

function SampleSwitch({
  sample,
  onSample,
}: {
  sample: SampleKey;
  onSample: (key: SampleKey) => void;
}) {
  return (
    <fieldset className="sp-samples">
      <legend className="sp-muted mb-3 text-sm">
        Sample data (made up): see how the design holds up. The scene is chosen in the header.
      </legend>
      <div className="flex flex-wrap gap-3">
        {sampleKeys.map((key) => (
          <label key={key}>
            <input
              type="radio"
              name="sp-sample"
              className="sr-only"
              checked={sample === key}
              onChange={() => {
                onSample(key);
              }}
            />
            <span className="sp-choice">{sampleLabels[key]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
