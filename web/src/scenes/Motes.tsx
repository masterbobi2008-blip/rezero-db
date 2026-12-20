import type { CSSProperties } from "react";
import type { Season } from "./scenes";
import "./stage.css";

/**
 * What the scene lets fall inside it: petals in spring, fireflies in summer,
 * leaves in autumn, snow in winter. A quiet layer over the painting and under
 * the writing (design concept 3, phase 16.1; Home, phase 29); it is clipped to the scene and
 * fades with its bottom edge, so nothing falls onto the deck (round 2).
 * Decoration only: hidden from screen readers,
 * a fixed list worked out once (no randomness, so every visit looks the same),
 * and gone when the device's reduce-motion is on.
 */
const motes = Array.from({ length: 16 }, (_, i) => ({
  i,
  x: (i * 37 + 11) % 96,
  y: (i * 53 + 7) % 90,
  size: 7 + ((i * 5) % 7),
  dur: 15 + ((i * 7) % 12),
  del: -((i * 5) % 13) * 1.7,
  dx: (((i * 13) % 7) - 3) * 16,
  rot: 120 + ((i * 29) % 240),
  o: 0.32 + ((i * 3) % 5) * 0.08,
}));

export function Motes({ season }: { season: Season }) {
  return (
    <div className="st-motes" data-season={season} aria-hidden="true">
      {motes.map((m) => (
        <span
          key={m.i}
          className="st-mote"
          style={
            {
              "--x": `${String(m.x)}%`,
              "--y": `${String(m.y)}%`,
              "--s": `${String(m.size)}px`,
              "--dur": `${String(m.dur)}s`,
              "--del": `${String(m.del)}s`,
              "--dx": `${String(m.dx)}px`,
              "--rot": `${String(m.rot)}deg`,
              "--o": m.o,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
