import { Link } from "@tanstack/react-router";
import { m } from "motion/react";
import { useState, type CSSProperties } from "react";
import type { HomeView } from "../../api/client";
import {
  formatCount,
  formatDate,
  formatLongDate,
  formatNearDate,
  formatWeekday,
  formatWhole,
} from "../../format/format";
import { sampleKeys, sampleLabels, type SampleKey } from "../concepts/sample";
import { step } from "../concepts/step";
import { greetings } from "../Home";
import { SceneStage } from "./SceneStage";
import { sceneName, scenes, spiritSearch, type SceneKey } from "./scenes";
import { Spine, SpringSpine } from "./shared";

type Item = NonNullable<HomeView["current"]>;

/**
 * Design concept 3, "spirit lights through the year": Home as a painted scene
 * (one of twelve, chosen in the header) over a calm, dark deck. The first
 * screen is the scene with the greeting and the day number; below it, what
 * you're reading as a thread of warm light, the shelf as spines, the week as
 * seven small lights, what's next. It draws a HomeView (the contract's shape)
 * and works no number out: the thread is scaled by the browser's own CSS.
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
  return (
    <div>
      <section aria-labelledby="sp-day" className="sp-top" data-ink={info.ink}>
        <SceneStage scene={scene} />
        {/* The greeting follows the scene's time of day: for now the scene is
            chosen by hand, later it will follow Sofia's clock. */}
        <div className="sp-hero">
          <p className="sp-greeting">{greetings[info.greeting]}</p>
          <h1 id="sp-day" className="sp-day">
            <span className="sp-day-word" aria-hidden="true">
              Day
            </span>
            <span aria-hidden="true">
              {Array.from(formatWhole(view.journeyDay)).map((digit, i) => (
                <span key={i} className="sp-digit" style={step(i)}>
                  {digit}
                </span>
              ))}
            </span>
            <span className="sr-only">Day {formatWhole(view.journeyDay)}</span>
          </h1>
          <p className="sp-date">of your journey · {formatLongDate(view.today)}</p>
        </div>
        <p className="sp-chip sp-caption">
          {sceneName(scene)} · {info.caption}
        </p>
      </section>

      {/* Keyed by the sample, so choosing another one plays the entrance again. */}
      <div key={sample} className="sp-deck">
        <div className="sp-wrap">
          <NowReading item={view.current} />
          <Shelf view={view} sample={sample} scene={scene} />
          <Week week={view.week} today={view.today} />

          <div className="sp-section sp-pair">
            <UpNext item={view.upNext} />
            {view.queueFinishes !== undefined && (
              <section aria-labelledby="sp-queue" className="sp-rise" style={step(2)}>
                <h2 id="sp-queue" className="sp-eyebrow">
                  Queue finishes
                </h2>
                <p className="sp-big-date">{formatDate(view.queueFinishes)}</p>
              </section>
            )}
          </div>

          <SampleSwitch sample={sample} onSample={onSample} />
        </div>
      </div>
    </div>
  );
}

// --- Now reading: a thread of warm light --------------------------------------

function NowReading({ item }: { item: HomeView["current"] }) {
  return (
    <section aria-labelledby="sp-now" className="sp-section sp-rise" style={step(0)}>
      <h2 id="sp-now" className="sp-eyebrow">
        Now reading
      </h2>
      {item === undefined ? (
        <div className="sp-now-head">
          <p className="sp-title">Nothing started yet. The first page is waiting.</p>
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
    <>
      <div className="sp-now-head">
        <div className="min-w-0">
          <h3 className="sp-title">{item.title}</h3>
          <p className="sp-muted mt-2">
            {kind}
            {item.placement !== undefined && ` · after Volume ${formatWhole(item.placement)}`}
          </p>
        </div>
        <LogReading />
      </div>

      {known && (
        <div
          className="sp-thread"
          style={{ "--done": p.pagesDone, "--total": p.textPages } as CSSProperties}
          role="progressbar"
          aria-label="Pages read"
          aria-valuemin={0}
          aria-valuemax={p.textPages}
          aria-valuenow={p.pagesDone}
        >
          <span className="sp-thread-track" aria-hidden="true" />
          <span className="sp-thread-lit" aria-hidden="true" />
          <span className="sp-thread-dotwrap" aria-hidden="true">
            <m.span
              className="sp-thread-dot"
              initial={{ scale: 0.2 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 240, damping: 7, delay: 1.9 }}
            />
          </span>
        </div>
      )}

      {known ? (
        <p className="sp-stats">
          <strong>
            {formatWhole(p.pagesDone)} / {formatWhole(p.textPages)} pages
          </strong>{" "}
          · next page {formatWhole(p.nextPage)}
        </p>
      ) : (
        <p className="sp-stats">{formatCount(p.pagesDone, "page")} read</p>
      )}
      {item.chapterLine !== undefined && <p className="sp-note">{item.chapterLine}</p>}
      {item.aboutDays !== undefined && (
        <p className="sp-muted mt-1">about {formatCount(item.aboutDays, "reading day")}</p>
      )}
    </>
  );
}

/** A stand-in: logging pages comes with the reading pages. */
function LogReading() {
  const [pressed, setPressed] = useState(false);
  return (
    <div>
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
        <p role="status" className="sp-muted mt-3 max-w-64 text-sm">
          A stand-in for the design: logging pages comes with the reading pages.
        </p>
      )}
    </div>
  );
}

// --- The shelf: spines ------------------------------------------------------------

function Shelf({ view, sample, scene }: { view: HomeView; sample: SampleKey; scene: SceneKey }) {
  const { volumes, completedStories } = view.shelf;
  const search = spiritSearch(sample, scene);
  // A volume being read gets its own outlined spine; anything else (a side
  // story, or the very start) leaves a small light at the shelf's end instead.
  // A volume not reached shows nothing at all: no gap, no count.
  const reading = view.current?.kind === "volume" ? view.current.volume : undefined;
  const hereAt = reading === undefined ? (view.current?.title ?? "The very start") : undefined;

  return (
    <section aria-labelledby="sp-shelf" className="sp-section sp-rise" style={step(1)}>
      <h2 id="sp-shelf" className="sp-eyebrow">
        Your shelf
      </h2>
      <ol className="sp-shelf">
        {volumes.map((v, i) => (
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
          <li className="sp-spine-in" style={step(volumes.length)}>
            <span role="img" aria-label={`Volume ${formatWhole(reading)}, reading now`}>
              <Spine volume={reading} now />
            </span>
            <span className="sp-reading-tag" aria-hidden="true">
              Reading now
            </span>
          </li>
        )}
        {hereAt !== undefined && (
          <li className="sp-here">
            <span className="sp-here-light" aria-hidden="true" />
            <span>
              You are here: <strong>{hereAt}</strong>
            </span>
          </li>
        )}
      </ol>
      <p className="sp-muted mt-3">
        {formatCount(volumes.length, "volume")} finished ·{" "}
        {formatCount(completedStories, "side story", "side stories")} completed
      </p>
    </section>
  );
}

// --- This week: seven small lights ----------------------------------------------

function Week({ week, today }: { week: HomeView["week"]; today: string }) {
  let summary = "";
  if (week.pagesToday > 0) summary = `${formatCount(week.pagesToday, "page")} today`;
  else if (week.lastReadingDate === undefined) summary = "No pages logged yet";
  else if (week.daysSinceLastReading !== undefined && week.daysSinceLastReading > 0)
    summary = `No pages since ${formatNearDate(week.lastReadingDate, today)}, ${formatCount(week.daysSinceLastReading, "day")} ago`;

  return (
    <section aria-labelledby="sp-week" className="sp-section sp-rise" style={step(3)}>
      <div className="sp-week-head">
        <h2 id="sp-week" className="sp-eyebrow">
          This week
        </h2>
        <p className="sp-serif text-xl">{summary}</p>
      </div>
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
              <span className="sp-weekday-count" aria-hidden="true">
                {d.pages > 0 ? formatWhole(d.pages) : d.future ? "" : "–"}
              </span>
              <span
                className={`sp-light sp-light--${kind}${d.today ? " sp-light--today" : ""}`}
                style={step(i)}
                aria-hidden="true"
              />
              <span aria-hidden="true">{formatWeekday(d.date, "short")}</span>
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

// --- Up next ------------------------------------------------------------------------

function UpNext({ item }: { item: HomeView["upNext"] }) {
  return (
    <section aria-labelledby="sp-next" className="sp-rise" style={step(1)}>
      <h2 id="sp-next" className="sp-eyebrow">
        Up next
      </h2>
      {item === undefined ? (
        <p className="mt-3 text-lg">Nothing queued.</p>
      ) : (
        <div className="mt-4 flex items-center gap-5">
          <span className="sp-cover" aria-hidden="true">
            {item.cover.placeholder}
          </span>
          <div>
            <p className="sp-serif text-2xl">{item.title}</p>
            {item.aboutDays !== undefined && (
              <p className="sp-muted mt-1">about {formatCount(item.aboutDays, "reading day")}</p>
            )}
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
    <fieldset className="mt-16">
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
