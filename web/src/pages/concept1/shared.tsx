import type { CSSProperties } from "react";

/** A step number the CSS multiplies into an animation delay (`--i`). */
export function step(i: number): CSSProperties {
  return { "--i": i } as CSSProperties;
}

/** The page transition's shared name for a finished volume's marker. */
export function markerName(volume: number): CSSProperties {
  return { viewTransitionName: `atlas-vol-${String(volume)}` };
}

/** "You are here": a brass map pin. */
export function Pin() {
  return (
    <svg viewBox="0 0 56 56" aria-hidden="true" focusable="false">
      <path d="M28 54C28 54 8 34 8 22a20 20 0 1 1 40 0c0 12-20 32-20 32Z" fill="currentColor" />
      <circle cx="28" cy="22" r="7" style={{ fill: "var(--atlas-ink)" }} />
    </svg>
  );
}
