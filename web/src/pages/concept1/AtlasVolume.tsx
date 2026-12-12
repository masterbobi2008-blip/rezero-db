import { Link } from "@tanstack/react-router";
import { formatCount, formatWhole } from "../../format/format";
import { samples, searchFor, type SampleKey } from "../concepts/sample";
import { step } from "../concepts/step";
import { markerName } from "./shared";

/**
 * The one page you can step into from the trail: a finished volume's stop.
 * Its marker is the trail's marker, grown (the page transition moves it).
 * A stand-in: the real page comes with the design phases for volumes.
 */
export function AtlasVolume({ number, sample }: { number: number; sample: SampleKey }) {
  const volumes = samples[sample].shelf.volumes;
  const volume = volumes.find((v) => v.number === number);
  const before = volumes.find((v) => v.number === number - 1);
  const after = volumes.find((v) => v.number === number + 1);
  const search = searchFor(sample);

  return (
    <div className="pt-4">
      <Link to="/concept/1" search={search} viewTransition className="atlas-link -ml-3">
        ← Back to the trail
      </Link>

      {volume === undefined ? (
        <section aria-labelledby="atlas-volume" className="atlas-card mt-6 p-6">
          <h1 id="atlas-volume" className="atlas-serif text-3xl font-bold">
            Not on this map
          </h1>
          <p className="mt-2">This sample has no such stop.</p>
        </section>
      ) : (
        <section aria-labelledby="atlas-volume" className="mt-8">
          <div className="flex items-center gap-6">
            <div
              className="atlas-marker atlas-marker--done atlas-marker--big"
              style={markerName(volume.number)}
              aria-hidden="true"
            >
              {formatWhole(volume.number)}
            </div>
            <div className="atlas-rise" style={step(1)}>
              <p className="text-(--atlas-muted)">Finished</p>
              <h1 id="atlas-volume" className="atlas-serif text-4xl font-bold sm:text-6xl">
                Volume {formatWhole(volume.number)}
              </h1>
            </div>
          </div>

          <dl className="mt-10 grid gap-6 sm:grid-cols-2">
            <div className="atlas-card atlas-rise p-6" style={step(3)}>
              <dt className="atlas-eyebrow">Read in</dt>
              <dd className="atlas-serif mt-2 text-3xl font-bold">
                {formatCount(volume.days, "day")}
              </dd>
            </div>
            {volume.textPages > 0 && (
              <div className="atlas-card atlas-rise p-6" style={step(4)}>
                <dt className="atlas-eyebrow">Length</dt>
                <dd className="atlas-serif mt-2 text-3xl font-bold">
                  {formatCount(volume.textPages, "page")}
                </dd>
              </div>
            )}
          </dl>

          <p className="atlas-rise mt-8 text-(--atlas-muted)" style={step(5)}>
            A stand-in page: the real one (chapters, ratings, notes) comes with the volume pages.
          </p>

          <nav aria-label="Other stops" className="mt-8 flex flex-wrap gap-3">
            {before !== undefined && (
              <Link
                to="/concept/1/volume/$number"
                params={{ number: String(before.number) }}
                search={search}
                viewTransition
                className="atlas-link"
              >
                ← Volume {formatWhole(before.number)}
              </Link>
            )}
            {after !== undefined && (
              <Link
                to="/concept/1/volume/$number"
                params={{ number: String(after.number) }}
                search={search}
                viewTransition
                className="atlas-link"
              >
                Volume {formatWhole(after.number)} →
              </Link>
            )}
          </nav>
        </section>
      )}
    </div>
  );
}
