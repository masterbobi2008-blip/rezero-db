import { Link } from "@tanstack/react-router";
import { m } from "motion/react";
import type { CSSProperties } from "react";
import type { HomeView } from "../../api/client";
import {
  formatCount,
  formatDate,
  formatLongDate,
  formatNearDate,
  formatWeekday,
  formatWhole,
} from "../../format/format";
import { sampleKeys, sampleLabels, searchFor, type SampleKey } from "../concepts/sample";
import { step } from "../concepts/step";
import { greetings } from "../Home";
import { SpringStar, StarGlyph, starName, zoomFrom } from "./shared";
import { spots, type Spot } from "./sky";

type Item = NonNullable<HomeView["current"]>;

/**
 * Design concept 2, "the observatory": Home under a night sky. The first
 * screen is the sky, with the day number and your journey as a constellation
 * (a star for each finished volume, you, and a faint one ahead); below it,
 * the deck: what you're reading as an orbit, what's next, and the week as
 * seven stars over a horizon. It draws a HomeView (the contract's shape) and
 * works no number out: the orbit is scaled by the browser's own CSS.
 */
export function ObservatoryHome({
  view,
  sample,
  onSample,
}: {
  view: HomeView;
  sample: SampleKey;
  onSample: (key: SampleKey) => void;
}) {
  const { volumes, completedStories } = view.shelf;
  return (
    // Keyed by the sample, so choosing another one plays the entrance again.
    <div key={sample}>
      <section aria-labelledby="obs-day" className="obs-sky">
        <div className="obs-hero">
          <div className="obs-hero-scroll">
            <p className="obs-rise obs-greeting" style={step(0)}>
              {greetings[view.greeting]}
            </p>
            <h1 id="obs-day" className="obs-display obs-day">
              <span className="obs-day-word obs-rise" style={step(1)} aria-hidden="true">
                Day
              </span>
              <span className="obs-day-number" aria-hidden="true">
                {Array.from(formatWhole(view.journeyDay)).map((digit, i) => (
                  <span key={i} className="obs-digit" style={step(i + 2)}>
                    {digit}
                  </span>
                ))}
              </span>
              <span className="sr-only">Day {formatWhole(view.journeyDay)}</span>
            </h1>
            <p className="obs-rise obs-date" style={step(5)}>
              of your journey · {formatLongDate(view.today)}
            </p>
          </div>
        </div>

        <Constellation view={view} sample={sample} />

        <p className="obs-tally obs-rise" style={step(8)}>
          {formatCount(volumes.length, "volume")} finished ·{" "}
          {formatCount(completedStories, "side story", "side stories")} completed
        </p>
      </section>

      <div className="obs-deck">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <NowReading item={view.current} />

          <div className="obs-pair">
            <UpNext item={view.upNext} />
            {view.queueFinishes !== undefined && (
              <section aria-labelledby="obs-queue" className="obs-rise" style={step(2)}>
                <h2 id="obs-queue" className="obs-eyebrow">
                  Queue finishes
                </h2>
                <p className="obs-display obs-big-date">{formatDate(view.queueFinishes)}</p>
              </section>
            )}
          </div>

          <Week week={view.week} today={view.today} />

          <SampleSwitch sample={sample} onSample={onSample} />
        </div>
      </div>
    </div>
  );
}

// --- The constellation: your volumes, you, and the next one ------------------

/** A spot's place for the CSS (both layouts) and its turn to light up. */
function spotStyle(spot: Spot, i: number): CSSProperties {
  return {
    "--wx": spot.wide[0],
    "--wy": spot.wide[1],
    "--nx": spot.narrow[0],
    "--ny": spot.narrow[1],
    "--i": i,
  } as CSSProperties;
}

function Constellation({ view, sample }: { view: HomeView; sample: SampleKey }) {
  const { volumes, nextVolume } = view.shelf;
  // Finished volumes take the first spots, then you, then the one ahead.
  const used = spots.slice(0, volumes.length + (nextVolume === undefined ? 1 : 2));
  const you = spots[volumes.length];
  const ahead = nextVolume === undefined ? undefined : spots[volumes.length + 1];

  return (
    <section aria-labelledby="obs-sky-name" className="obs-constellation">
      <h2 id="obs-sky-name" className="sr-only">
        Your sky
      </h2>
      <Lines spots={used} layout="wide" toNext={ahead !== undefined} />
      <Lines spots={used} layout="narrow" toNext={ahead !== undefined} />
      <ol className="obs-stars">
        {volumes.map((v, i) => {
          const spot = spots[i];
          if (spot === undefined) return null;
          return (
            <li key={v.number} className="obs-spot" style={spotStyle(spot, i)}>
              <Link
                to="/concept/2/volume/$number"
                params={{ number: String(v.number) }}
                search={searchFor(sample)}
                viewTransition={{ types: ["obs-in"] }}
                onClick={(e) => {
                  zoomFrom(e.currentTarget);
                }}
                className="obs-star-hit"
                aria-label={`Volume ${formatWhole(v.number)}, finished in ${formatCount(v.days, "day")}`}
              >
                <SpringStar className="obs-spring">
                  <span className="obs-star" style={starName(v.number)}>
                    <StarGlyph />
                  </span>
                </SpringStar>
              </Link>
              <p className="obs-spot-label" aria-hidden="true">
                <span className="obs-spot-name">Vol. {formatWhole(v.number)}</span>
                <span className="obs-spot-note">{formatCount(v.days, "day")}</span>
              </p>
            </li>
          );
        })}
        {you !== undefined && (
          <li className="obs-spot obs-spot--you" style={spotStyle(you, volumes.length)}>
            <span className="obs-you" aria-hidden="true">
              <span className="obs-you-core" />
            </span>
            <p className="obs-spot-label">
              <span className="obs-spot-name text-(--obs-gold)">You are here</span>
              <span className="obs-spot-note">{view.current?.title ?? "The very start"}</span>
            </p>
          </li>
        )}
        {ahead !== undefined && nextVolume !== undefined && (
          <li className="obs-spot obs-spot--ahead" style={spotStyle(ahead, volumes.length + 1)}>
            <span className="obs-ahead" aria-hidden="true" />
            <p className="obs-spot-label">
              <span className="obs-spot-name">Vol. {formatWhole(nextVolume)}</span>
              <span className="obs-spot-note">still ahead</span>
            </p>
          </li>
        )}
      </ol>
    </section>
  );
}

/**
 * The lines between the stars, for one layout (the CSS shows one of the two).
 * Each line grows from its first star; the last one, to the star ahead, is
 * dashed. The sky's box is 100 × 100 here, stretched to fit.
 */
function Lines({
  spots: used,
  layout,
  toNext,
}: {
  spots: readonly Spot[];
  layout: "wide" | "narrow";
  toNext: boolean;
}) {
  const segments = used.slice(1).map((to, i) => ({ from: used[i], to, i }));
  return (
    <svg
      className={`obs-lines obs-lines--${layout}`}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {segments.map(({ from, to, i }) => {
        if (from === undefined) return null;
        const [x1, y1] = from[layout];
        const [x2, y2] = to[layout];
        const last = toNext && i === segments.length - 1;
        return (
          <line
            key={i}
            className={last ? "obs-line obs-line--ahead" : "obs-line"}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            style={
              { transformOrigin: `${String(x1)}px ${String(y1)}px`, "--i": i } as CSSProperties
            }
          />
        );
      })}
    </svg>
  );
}

// --- The deck: now reading, up next ------------------------------------------

function NowReading({ item }: { item: HomeView["current"] }) {
  return (
    <section aria-labelledby="obs-now" className="obs-now obs-rise" style={step(0)}>
      <h2 id="obs-now" className="obs-eyebrow">
        Now reading
      </h2>
      {item === undefined ? (
        <p className="obs-display mt-4 text-2xl sm:text-3xl">
          Nothing started yet. The first page is waiting.
        </p>
      ) : (
        <ItemBody item={item} />
      )}
    </section>
  );
}

function ItemBody({ item }: { item: Item }) {
  const p = item.progress;
  const kind = item.kind === "story" ? "Side story" : "Volume";
  const known = p.textPages > 0;
  return (
    <div className="obs-now-grid">
      <div
        className="obs-orbit"
        style={{ "--done": p.pagesDone, "--total": p.textPages } as CSSProperties}
        {...(known
          ? {
              role: "progressbar",
              "aria-label": "Pages read",
              "aria-valuemin": 0,
              "aria-valuemax": p.textPages,
              "aria-valuenow": p.pagesDone,
            }
          : {})}
      >
        <span className="obs-orbit-ring" aria-hidden="true" />
        {known && (
          <>
            <span className="obs-orbit-lit" aria-hidden="true" />
            <span className="obs-orbit-track" aria-hidden="true">
              <m.span
                className="obs-orbit-swing"
                initial={{ rotate: -110 }}
                animate={{ rotate: 0 }}
                transition={{ type: "spring", stiffness: 55, damping: 8, delay: 0.5 }}
              >
                <span className="obs-moon" />
              </m.span>
            </span>
          </>
        )}
        <span className="obs-cover" aria-hidden="true">
          {item.cover.placeholder}
        </span>
      </div>

      <div className="min-w-0">
        <h3 className="obs-display obs-title">{item.title}</h3>
        <p className="mt-2 text-(--obs-muted)">
          {kind}
          {item.placement !== undefined && ` · after Volume ${formatWhole(item.placement)}`}
        </p>
        {known ? (
          <p className="mt-5 text-lg">
            <strong className="obs-display text-2xl">
              {formatWhole(p.pagesDone)} / {formatWhole(p.textPages)} pages
            </strong>{" "}
            · next page {formatWhole(p.nextPage)}
          </p>
        ) : (
          <p className="mt-5 text-lg">{formatCount(p.pagesDone, "page")} read</p>
        )}
        {item.chapterLine !== undefined && <p className="mt-1">{item.chapterLine}</p>}
        {item.aboutDays !== undefined && (
          <p className="mt-1 text-(--obs-muted)">
            about {formatCount(item.aboutDays, "reading day")}
          </p>
        )}
      </div>
    </div>
  );
}

function UpNext({ item }: { item: HomeView["upNext"] }) {
  return (
    <section aria-labelledby="obs-next" className="obs-rise" style={step(1)}>
      <h2 id="obs-next" className="obs-eyebrow">
        Up next
      </h2>
      {item === undefined ? (
        <p className="mt-3 text-lg">Nothing queued.</p>
      ) : (
        <div className="mt-4 flex items-center gap-5">
          <span className="obs-orbit obs-orbit--small" aria-hidden="true">
            <span className="obs-orbit-ring" />
            <span className="obs-cover">{item.cover.placeholder}</span>
          </span>
          <div>
            <p className="obs-display text-2xl font-semibold">{item.title}</p>
            {item.aboutDays !== undefined && (
              <p className="mt-1 text-(--obs-muted)">
                about {formatCount(item.aboutDays, "reading day")}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

// --- This week: seven stars over a horizon -----------------------------------

function Week({ week, today }: { week: HomeView["week"]; today: string }) {
  let summary = "";
  if (week.pagesToday > 0) summary = `${formatCount(week.pagesToday, "page")} today`;
  else if (week.lastReadingDate === undefined) summary = "No pages logged yet";
  else if (week.daysSinceLastReading !== undefined && week.daysSinceLastReading > 0)
    summary = `No pages since ${formatNearDate(week.lastReadingDate, today)}, ${formatCount(week.daysSinceLastReading, "day")} ago`;

  return (
    <section aria-labelledby="obs-week" className="obs-week-wrap obs-rise" style={step(3)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="obs-week" className="obs-eyebrow">
          This week
        </h2>
        <p className="obs-display text-xl">{summary}</p>
      </div>
      <ol className="obs-week">
        {week.days.map((d, i) => {
          const kind = d.pages > 0 ? "read" : d.future ? "future" : "none";
          const what = d.future
            ? "not yet"
            : d.pages > 0
              ? formatCount(d.pages, "page")
              : "no pages";
          return (
            <li
              key={d.date}
              className="obs-weekday"
              style={step(i)}
              aria-current={d.today ? "date" : undefined}
            >
              <span className="obs-weekday-count obs-display" aria-hidden="true">
                {d.pages > 0 ? formatWhole(d.pages) : d.future ? "" : "–"}
              </span>
              <SpringStar className="obs-spring">
                <span
                  className={`obs-daystar obs-daystar--${kind}${d.today ? " obs-daystar--today" : ""}`}
                  aria-hidden="true"
                >
                  {kind === "read" && <StarGlyph />}
                </span>
              </SpringStar>
              <span className="obs-weekday-name" aria-hidden="true">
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

// --- Which sample to look at ------------------------------------------------------

function SampleSwitch({
  sample,
  onSample,
}: {
  sample: SampleKey;
  onSample: (key: SampleKey) => void;
}) {
  return (
    <fieldset className="mt-16">
      <legend className="mb-3 text-sm text-(--obs-muted)">
        Sample data (made up): see how the design holds up
      </legend>
      <div className="flex flex-wrap gap-3">
        {sampleKeys.map((key) => (
          <label key={key}>
            <input
              type="radio"
              name="obs-sample"
              className="sr-only"
              checked={sample === key}
              onChange={() => {
                onSample(key);
              }}
            />
            <span className="obs-choice">{sampleLabels[key]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
