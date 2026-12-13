import { Link } from "@tanstack/react-router";
import { formatCount, formatWhole } from "../../format/format";
import { samples, type SampleKey } from "../concepts/sample";
import { step } from "../concepts/step";
import { SceneStage } from "./SceneStage";
import { Motes } from "./Motes";
import { scenes, spiritSearch, type SceneKey } from "./scenes";
import { Spine } from "./shared";

/**
 * The one page you can step into from the shelf: a finished volume's spine,
 * grown into the page's header (the page transition lifts it there while the
 * painting settles into a short band). A stand-in: the real page comes with
 * the design phases for volumes.
 */
export function SpiritVolume({
  number,
  sample,
  scene,
}: {
  number: number;
  sample: SampleKey;
  scene: SceneKey;
}) {
  const volumes = samples[sample].shelf.volumes;
  const volume = volumes.find((v) => v.number === number);
  const before = volumes.find((v) => v.number === number - 1);
  const after = volumes.find((v) => v.number === number + 1);
  const search = spiritSearch(sample, scene);

  return (
    <div>
      <div className="sp-top">
        <SceneStage scene={scene} short />
        <Motes season={scenes[scene].season} />
      </div>
      <div className="sp-deck sp-deck--page">
        <div className="sp-wrap">
          {volume === undefined ? (
            <section aria-labelledby="sp-volume" className="sp-section">
              <h1 id="sp-volume" className="sp-volume-title">
                Not on this shelf
              </h1>
              <p className="mt-3 text-lg">This sample has no such volume.</p>
              <BackLink search={search} />
            </section>
          ) : (
            <section aria-labelledby="sp-volume">
              <div className="sp-volume-head">
                <Spine volume={volume.number} named />
                <div className="sp-rise" style={step(1)}>
                  <p className="sp-eyebrow">Finished</p>
                  <h1 id="sp-volume" className="sp-volume-title">
                    Volume {formatWhole(volume.number)}
                  </h1>
                </div>
              </div>

              <dl className="sp-facts">
                <div className="sp-rise" style={step(3)}>
                  <dt className="sp-eyebrow">Read in</dt>
                  <dd className="sp-fact">{formatCount(volume.days, "day")}</dd>
                </div>
                {volume.textPages > 0 && (
                  <div className="sp-rise" style={step(4)}>
                    <dt className="sp-eyebrow">Length</dt>
                    <dd className="sp-fact">{formatCount(volume.textPages, "page")}</dd>
                  </div>
                )}
              </dl>

              <p className="sp-rise sp-muted mt-10" style={step(5)}>
                A stand-in page: the real one (chapters, ratings, notes) comes with the volume
                pages.
              </p>

              <nav aria-label="The spines either side" className="mt-8 flex flex-wrap gap-3">
                {before !== undefined && (
                  <Link
                    to="/concept/3/volume/$number"
                    params={{ number: String(before.number) }}
                    search={search}
                    viewTransition
                    className="sp-chip sp-chip--line"
                  >
                    ← Volume {formatWhole(before.number)}
                  </Link>
                )}
                {after !== undefined && (
                  <Link
                    to="/concept/3/volume/$number"
                    params={{ number: String(after.number) }}
                    search={search}
                    viewTransition
                    className="sp-chip sp-chip--line"
                  >
                    Volume {formatWhole(after.number)} →
                  </Link>
                )}
              </nav>
              <BackLink search={search} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function BackLink({ search }: { search: ReturnType<typeof spiritSearch> }) {
  return (
    <p className="mt-8">
      <Link
        to="/concept/3"
        search={search}
        viewTransition={{ types: ["spirit-out"] }}
        className="sp-chip sp-chip--line"
      >
        ← Back to the shelf
      </Link>
    </p>
  );
}
