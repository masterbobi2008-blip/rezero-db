import { Link, Outlet } from "@tanstack/react-router";
import "./atlas.css";

/**
 * Design concept 1, "the atlas" (phase 14): the frame both of its pages sit
 * in. A dark map of invented hills and a dotted river sits behind everything
 * and drifts very slowly. It is made up: no real place, nothing from the story.
 */
export function AtlasFrame() {
  return (
    <div className="atlas">
      <AtlasMap />
      <div className="atlas-content mx-auto max-w-6xl px-4 pb-20 sm:px-8">
        <header className="flex min-h-16 flex-wrap items-center justify-between gap-x-6">
          <Link to="/" className="atlas-link atlas-serif -ml-3 text-lg font-semibold no-underline">
            ← Re:Zero DB
          </Link>
          <p className="text-sm text-(--atlas-muted)">
            Design concept 1 of 3 · the Atlas ·{" "}
            <a
              href="/concept/2"
              className="inline-flex min-h-11 items-center underline underline-offset-4"
            >
              see concept 2
            </a>
            {" · "}
            <a
              href="/concept/3"
              className="inline-flex min-h-11 items-center underline underline-offset-4"
            >
              see concept 3
            </a>
          </p>
        </header>
        <Outlet />
      </div>
    </div>
  );
}

// One hill's outline, drawn once and used at several sizes (contour lines).
const hill =
  "M-190-20C-200-110-110-170-20-160 80-155 170-120 185-30 200 60 140 140 40 160-60 178-180 130-190-20Z";

function AtlasMap() {
  return (
    <div className="atlas-map" aria-hidden="true">
      <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
        <defs>
          <path id="atlas-hill" className="atlas-contour" d={hill} />
        </defs>
        <g className="atlas-map-drift">
          {[1.1, 0.9, 0.72, 0.55, 0.4, 0.26, 0.14].map((scale) => (
            <use
              key={`a${String(scale)}`}
              href="#atlas-hill"
              transform={`translate(250 260) rotate(-12) scale(${String(scale)})`}
            />
          ))}
          {[1.3, 1.05, 0.82, 0.6, 0.4, 0.2].map((scale) => (
            <use
              key={`b${String(scale)}`}
              href="#atlas-hill"
              transform={`translate(980 560) rotate(24) scale(${String(scale)})`}
            />
          ))}
          {[0.6, 0.4, 0.22].map((scale) => (
            <use
              key={`c${String(scale)}`}
              href="#atlas-hill"
              transform={`translate(720 120) rotate(60) scale(${String(scale)})`}
            />
          ))}
          <path
            className="atlas-river"
            d="M-40 720C140 640 250 690 380 560S600 360 720 420 920 300 1240 140"
          />
        </g>
      </svg>
    </div>
  );
}
