import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { formatLongDate, formatWhole } from "../../format/format";
import { samples, type SampleKey } from "../concepts/sample";
import { step } from "../concepts/step";
import { Motes } from "./Motes";
import { SceneStage } from "./SceneStage";
import { scenes, spiritSearch, type SceneKey } from "./scenes";

/**
 * The page "Day N" opens (design concept 3, phase 16.1): a stand-in for the
 * Journey page, which comes with the journey phases. It shows the day, says so,
 * and lets the seven cyan spirits drift; "Back to Home" returns.
 */
export function SpiritJourney({ sample, scene }: { sample: SampleKey; scene: SceneKey }) {
  const view = samples[sample];
  const search = spiritSearch(sample, scene);

  return (
    <div>
      <div className="sp-top">
        <SceneStage scene={scene} short />
        <Motes season={scenes[scene].season} />
      </div>
      <div className="sp-deck sp-deck--page">
        <div className="sp-wrap">
          <section aria-labelledby="sp-journey" className="sp-journey">
            <p className="sp-eyebrow sp-rise" style={step(0)}>
              Day {formatWhole(view.journeyDay)}
            </p>
            <h1 id="sp-journey" className="sp-volume-title sp-rise" style={step(1)}>
              Your journey
            </h1>
            <p className="sp-journey-date sp-rise" style={step(2)}>
              {formatLongDate(view.today)}
            </p>
            <div className="sp-journey-spirits" aria-hidden="true">
              {[1, 2, 3, 4, 5, 6, 7].map((n, i) => (
                <span
                  key={n}
                  className="sp-orb sp-orb--read"
                  style={{ "--i": i, "--b": i } as CSSProperties}
                />
              ))}
            </div>
            <p className="sp-rise sp-muted mt-10" style={step(4)}>
              A stand-in page: the real one (the timeline, arcs and streaks) comes with the journey
              pages.
            </p>
            <p className="mt-8">
              <Link
                to="/concept/3"
                search={search}
                viewTransition={{ types: ["spirit-out"] }}
                className="sp-chip sp-chip--line"
              >
                ← Back to Home
              </Link>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
