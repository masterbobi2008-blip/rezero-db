import { Link, Outlet } from "@tanstack/react-router";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { useEffect, useRef, type RefObject } from "react";
import "./observatory.css";
import { farStars, midStars, nearStars, type Star } from "./sky";

/**
 * Design concept 2, "the observatory" (phase 15): the frame both of its pages
 * sit in. A night sky of three star layers stays behind everything: the
 * layers twinkle, slide at different speeds as the page scrolls, and (on a
 * laptop) shift a little with the pointer, so the sky has depth. Every star
 * is decoration; nothing from the story.
 *
 * Motion (the module) is loaded here for the springy parts only; with the
 * device's reduce-motion on, it moves nothing ("user").
 */
export function ObservatoryFrame() {
  const frame = useRef<HTMLDivElement>(null);
  usePointerDepth(frame);

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div ref={frame} className="obs">
          <NightSky />
          <div className="obs-content">
            <header className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 sm:px-8">
              <Link to="/" className="obs-link obs-display -ml-3 text-lg font-semibold">
                ← Re:Zero DB
              </Link>
              <p className="text-sm text-(--obs-muted)">
                Design concept 2 of 3 · the Observatory ·{" "}
                <a href="/concept/1" className="obs-link-inline">
                  see concept 1
                </a>
                {" · "}
                <a href="/concept/3" className="obs-link-inline">
                  see concept 3
                </a>
              </p>
            </header>
            <Outlet />
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}

/**
 * Hands the pointer's position to the CSS (`--px`, `--py`, and the window's
 * size), which works out how far each star layer shifts. Only with a mouse
 * or a pen, and never with the device's reduce-motion on.
 */
function usePointerDepth(frame: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = frame.current;
    if (el === null || typeof window.matchMedia !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      el.style.setProperty("--px", String(e.clientX));
      el.style.setProperty("--py", String(e.clientY));
      el.style.setProperty("--vw", String(window.innerWidth));
      el.style.setProperty("--vh", String(window.innerHeight));
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
    };
  }, [frame]);
}

function NightSky() {
  return (
    <div className="obs-night" aria-hidden="true">
      <div className="obs-band" />
      <StarLayer stars={farStars} depth="far" />
      <StarLayer stars={midStars} depth="mid" />
      <StarLayer stars={nearStars} depth="near" />
      <div className="obs-shooting" />
    </div>
  );
}

/** One layer: an outer box the scroll moves, an inner one the pointer moves. */
function StarLayer({ stars, depth }: { stars: readonly Star[]; depth: "far" | "mid" | "near" }) {
  const groups = [0, 1, 2, 3];
  return (
    <div className={`obs-layer obs-layer--${depth}`}>
      <div className="obs-layer-depth">
        <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
          {groups.map((g) => (
            <g key={g} className={`obs-twinkle obs-twinkle--${String(g)}`}>
              {stars
                .filter((s) => s[3] === g)
                .map(([x, y, r]) => (
                  <circle key={`${String(x)}-${String(y)}`} cx={x} cy={y} r={r} />
                ))}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
