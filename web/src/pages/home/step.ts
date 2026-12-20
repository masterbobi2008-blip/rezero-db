import type { CSSProperties } from "react";

/** A step number the CSS multiplies into an animation delay (`--i`), so parts come in one after another. */
export function step(i: number): CSSProperties {
  return { "--i": i } as CSSProperties;
}
