import { Link } from "@tanstack/react-router";
import { formatCount, formatWhole } from "../../format/format";
import { samples, searchFor, type SampleKey } from "../concepts/sample";
import { step } from "../concepts/step";
import { StarGlyph, starName } from "./shared";

/**
 * The one page you can step into from the sky: a finished volume's star,
 * grown into the page's header (the page transition flies it there while the
 * sky zooms in). A stand-in: the real page comes with the design phases for
 * volumes.
 */
export function ObservatoryVolume({ number, sample }: { number: number; sample: SampleKey }) {
  const volumes = samples[sample].shelf.volumes;
  const volume = volumes.find((v) => v.number === number);
  const before = volumes.find((v) => v.number === number - 1);
  const after = volumes.find((v) => v.number === number + 1);
  const search = searchFor(sample);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 pb-24 sm:px-8">
      <Link
        to="/concept/2"
        search={search}
        viewTransition={{ types: ["obs-out"] }}
        className="obs-link -ml-3"
      >
        ← Back to the sky
      </Link>

      {volume === undefined ? (
        <section aria-labelledby="obs-volume" className="mt-10">
          <h1 id="obs-volume" className="obs-display text-4xl font-bold">
            Not in this sky
          </h1>
          <p className="mt-3 text-lg">This sample has no such star.</p>
        </section>
      ) : (
        <section aria-labelledby="obs-volume" className="mt-10">
          <div className="obs-volume-head">
            <span
              className="obs-star obs-star--big"
              style={starName(volume.number)}
              aria-hidden="true"
            >
              <StarGlyph />
            </span>
            <div className="obs-rise" style={step(1)}>
              <p className="obs-eyebrow">Finished</p>
              <h1 id="obs-volume" className="obs-display obs-volume-title">
                Volume {formatWhole(volume.number)}
              </h1>
            </div>
          </div>

          <dl className="obs-facts">
            <div className="obs-rise" style={step(3)}>
              <dt className="obs-eyebrow">Read in</dt>
              <dd className="obs-display obs-fact">{formatCount(volume.days, "day")}</dd>
            </div>
            {volume.textPages > 0 && (
              <div className="obs-rise" style={step(4)}>
                <dt className="obs-eyebrow">Length</dt>
                <dd className="obs-display obs-fact">{formatCount(volume.textPages, "page")}</dd>
              </div>
            )}
          </dl>

          <p className="obs-rise mt-10 text-(--obs-muted)" style={step(5)}>
            A stand-in page: the real one (chapters, ratings, notes) comes with the volume pages.
          </p>

          <nav aria-label="The stars either side" className="mt-8 flex flex-wrap gap-3">
            {before !== undefined && (
              <Link
                to="/concept/2/volume/$number"
                params={{ number: String(before.number) }}
                search={search}
                viewTransition
                className="obs-choice"
              >
                ← Volume {formatWhole(before.number)}
              </Link>
            )}
            {after !== undefined && (
              <Link
                to="/concept/2/volume/$number"
                params={{ number: String(after.number) }}
                search={search}
                viewTransition
                className="obs-choice"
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
