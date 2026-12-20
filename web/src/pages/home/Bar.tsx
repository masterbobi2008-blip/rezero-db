import type { CSSProperties } from "react";

/**
 * The progress bar: a track, a fill running through the seven spirit colours along the whole
 * track (so the later colours only show as you get further), and a cover that slides off it.
 * Everything that depends on how far you've read (brightness, the glow at the tip, the
 * sparkles near the end) is scaled by CSS from the two numbers the API sent; React only passes
 * them on. A total of 0 draws an empty bar.
 */
export function Bar({ done, total }: { done: number; total: number }) {
  if (total <= 0) {
    return (
      <div className="hm-bar" aria-hidden="true">
        <span className="hm-bar-track" />
      </div>
    );
  }
  return (
    <div
      className="hm-bar"
      style={{ "--done": done, "--total": total } as CSSProperties}
      role="progressbar"
      aria-label="Pages read"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <span className="hm-bar-track" aria-hidden="true">
        <span className="hm-bar-fill" />
        <span className="hm-bar-sheen" />
        <span className="hm-bar-cover" />
      </span>
      <span className="hm-bar-head" aria-hidden="true">
        <span className="hm-bar-glow" />
        <span className="hm-bar-core" />
        <span className="hm-bar-sparks">
          <i />
          <i />
          <i />
        </span>
      </span>
    </div>
  );
}
