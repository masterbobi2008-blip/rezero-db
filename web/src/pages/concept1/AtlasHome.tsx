import { Link } from "@tanstack/react-router";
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
import { greetings } from "../Home";
import { sampleKeys, sampleLabels, searchFor, type SampleKey } from "../concepts/sample";
import { step } from "../concepts/step";
import { markerName, Pin } from "./shared";

type Item = NonNullable<HomeView["current"]>;

/**
 * Design concept 1, "the atlas": Home as a map of the journey. It draws a
 * HomeView (the contract's shape) and nothing else, so the design picked after
 * phase 16 can be wired to the real view. The numbers shown are the ones in
 * the view; the page works none out (the progress bars are scaled by the
 * browser's own CSS from the two numbers).
 */
export function AtlasHome({
  view,
  sample,
  onSample,
}: {
  view: HomeView;
  sample: SampleKey;
  onSample: (key: SampleKey) => void;
}) {
  return (
    // Keyed by the sample, so choosing another one plays the entrance again.
    <div key={sample}>
      <section aria-labelledby="atlas-day" className="pt-6 pb-10 sm:pt-10">
        <p className="atlas-rise text-lg" style={step(0)}>
          {greetings[view.greeting]}
        </p>
        <div className="atlas-cartouche atlas-rise mt-4 px-6 py-1 sm:px-10" style={step(1)}>
          <h1 id="atlas-day" className="atlas-serif atlas-day-number font-bold">
            Day {formatWhole(view.journeyDay)}
          </h1>
        </div>
        <p className="atlas-rise mt-6 text-lg" style={step(2)}>
          of your journey · {formatLongDate(view.today)}
        </p>
      </section>

      <Trail view={view} sample={sample} />

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <NowReading item={view.current} />
        <div className="grid gap-6">
          <UpNext item={view.upNext} />
          {view.queueFinishes !== undefined && (
            <section
              aria-labelledby="atlas-queue"
              className="atlas-card atlas-rise p-6"
              style={step(7)}
            >
              <h2 id="atlas-queue" className="atlas-eyebrow">
                Queue finishes
              </h2>
              <p className="atlas-serif mt-2 text-3xl font-bold">
                {formatDate(view.queueFinishes)}
              </p>
            </section>
          )}
        </div>
      </div>

      <Week week={view.week} today={view.today} />

      <SampleSwitch sample={sample} onSample={onSample} />
    </div>
  );
}

// --- The trail: one stop for each finished volume, you, and the next one ---

function Trail({ view, sample }: { view: HomeView; sample: SampleKey }) {
  const { volumes, completedStories, nextVolume } = view.shelf;
  return (
    <section aria-labelledby="atlas-trail" className="atlas-rise" style={step(3)}>
      <h2 id="atlas-trail" className="atlas-eyebrow mb-5">
        Your trail
      </h2>
      <ol className="atlas-trail">
        {volumes.map((v, i) => (
          <li key={v.number} className="atlas-stop" style={step(i)}>
            <Link
              to="/concept/1/volume/$number"
              params={{ number: String(v.number) }}
              search={searchFor(sample)}
              viewTransition
              className="atlas-marker atlas-marker--done"
              style={markerName(v.number)}
              aria-label={`Volume ${formatWhole(v.number)}, finished in ${formatCount(v.days, "day")}`}
            >
              <span aria-hidden="true">{formatWhole(v.number)}</span>
            </Link>
            <div>
              <p className="atlas-stop-name">Vol. {formatWhole(v.number)}</p>
              <p className="atlas-stop-note">{formatCount(v.days, "day")}</p>
            </div>
          </li>
        ))}
        <li className="atlas-stop" style={step(volumes.length)}>
          <span className="atlas-marker atlas-marker--here">
            <Pin />
          </span>
          <div>
            <p className="atlas-stop-name text-(--atlas-brass)">You are here</p>
            <p className="atlas-stop-note">{view.current?.title ?? "The very start"}</p>
          </div>
        </li>
        {nextVolume !== undefined && (
          <li className="atlas-stop" style={step(volumes.length + 1)}>
            <span className="atlas-marker atlas-marker--next" aria-hidden="true">
              ?
            </span>
            <div>
              <p className="atlas-stop-name">Vol. {formatWhole(nextVolume)}</p>
              <p className="atlas-stop-note">still ahead</p>
            </div>
          </li>
        )}
      </ol>
      <p className="mt-6 text-sm text-(--atlas-muted)">
        {formatCount(volumes.length, "volume")} finished ·{" "}
        {formatCount(completedStories, "side story", "side stories")} completed
      </p>
    </section>
  );
}

// --- Field notes -------------------------------------------------------------

function NowReading({ item }: { item: HomeView["current"] }) {
  return (
    <section aria-labelledby="atlas-now" className="atlas-card atlas-rise p-6" style={step(5)}>
      <h2 id="atlas-now" className="atlas-eyebrow">
        Now reading
      </h2>
      {item === undefined ? (
        <p className="mt-3 text-lg">Nothing started yet. The first page is waiting.</p>
      ) : (
        <ItemBody item={item} />
      )}
    </section>
  );
}

function ItemBody({ item }: { item: Item }) {
  const p = item.progress;
  const kind = item.kind === "story" ? "Side story" : "Volume";
  return (
    <div className="mt-3 grid grid-cols-[5.5rem_1fr] gap-5 sm:grid-cols-[7rem_1fr]">
      <div className="atlas-cover" aria-hidden="true">
        {item.cover.placeholder}
      </div>
      <div className="min-w-0">
        <h3 className="atlas-serif text-2xl leading-snug font-bold sm:text-3xl">{item.title}</h3>
        <p className="mt-1 text-sm text-(--atlas-muted)">
          {kind}
          {item.placement !== undefined && ` · after Volume ${formatWhole(item.placement)}`}
        </p>
        {p.textPages > 0 ? (
          <>
            <div
              role="progressbar"
              aria-label="Pages read"
              aria-valuemin={0}
              aria-valuemax={p.textPages}
              aria-valuenow={p.pagesDone}
              className="atlas-bar mt-5"
            >
              <div
                className="atlas-fill"
                style={{ "--done": p.pagesDone, "--total": p.textPages } as CSSProperties}
              />
            </div>
            <p className="mt-2">
              <strong>
                {formatWhole(p.pagesDone)} / {formatWhole(p.textPages)} pages
              </strong>{" "}
              · next page {formatWhole(p.nextPage)}
            </p>
          </>
        ) : (
          <p className="mt-5">{formatCount(p.pagesDone, "page")} read</p>
        )}
        {item.chapterLine !== undefined && <p className="mt-1">{item.chapterLine}</p>}
        {item.aboutDays !== undefined && (
          <p className="mt-1 text-(--atlas-muted)">
            about {formatCount(item.aboutDays, "reading day")}
          </p>
        )}
      </div>
    </div>
  );
}

function UpNext({ item }: { item: HomeView["upNext"] }) {
  return (
    <section aria-labelledby="atlas-next" className="atlas-card atlas-rise p-6" style={step(6)}>
      <h2 id="atlas-next" className="atlas-eyebrow">
        Up next
      </h2>
      {item === undefined ? (
        <p className="mt-3 text-lg">Nothing queued.</p>
      ) : (
        <div className="mt-3 flex items-center gap-4">
          <div className="atlas-cover w-14 shrink-0" aria-hidden="true">
            {item.cover.placeholder}
          </div>
          <div>
            <p className="atlas-serif text-2xl font-bold">{item.title}</p>
            {item.aboutDays !== undefined && (
              <p className="mt-1 text-sm text-(--atlas-muted)">
                about {formatCount(item.aboutDays, "reading day")}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

// --- This week: Monday to Sunday ----------------------------------------------

function Week({ week, today }: { week: HomeView["week"]; today: string }) {
  let summary = "";
  if (week.pagesToday > 0) summary = `${formatCount(week.pagesToday, "page")} today`;
  else if (week.lastReadingDate === undefined) summary = "No pages logged yet";
  else if (week.daysSinceLastReading !== undefined && week.daysSinceLastReading > 0)
    summary = `No pages since ${formatNearDate(week.lastReadingDate, today)}, ${formatCount(week.daysSinceLastReading, "day")} ago`;

  return (
    <section
      aria-labelledby="atlas-week"
      className="atlas-card atlas-rise mt-6 p-6"
      style={step(8)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="atlas-week" className="atlas-eyebrow">
          This week
        </h2>
        <p>{summary}</p>
      </div>
      <ol className="atlas-week mt-5">
        {week.days.map((d, i) => {
          const dot = [
            "atlas-day-dot",
            d.pages > 0 ? "atlas-day-dot--read" : d.future ? "" : "atlas-day-dot--none",
            d.today ? "atlas-day-dot--today" : "",
          ].join(" ");
          const what = d.future
            ? "not yet"
            : d.pages > 0
              ? formatCount(d.pages, "page")
              : "no pages";
          return (
            <li key={d.date} className="atlas-day" aria-current={d.today ? "date" : undefined}>
              <span aria-hidden="true">{formatWeekday(d.date, "short")}</span>
              <span className={dot} style={step(i)} aria-hidden="true">
                {d.pages > 0 ? formatWhole(d.pages) : d.future ? "" : "–"}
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

// --- Which sample to look at ----------------------------------------------------

function SampleSwitch({
  sample,
  onSample,
}: {
  sample: SampleKey;
  onSample: (key: SampleKey) => void;
}) {
  return (
    <fieldset className="mt-10">
      <legend className="mb-3 text-sm text-(--atlas-muted)">
        Sample data (made up): see how the design holds up
      </legend>
      <div className="flex flex-wrap gap-3">
        {sampleKeys.map((key) => (
          <label key={key}>
            <input
              type="radio"
              name="atlas-sample"
              className="sr-only"
              checked={sample === key}
              onChange={() => {
                onSample(key);
              }}
            />
            <span className="atlas-choice">{sampleLabels[key]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
