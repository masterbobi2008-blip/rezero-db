import { m, useReducedMotion } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import { formatWhole } from "../../format/format";

/**
 * The shelf's invented spines (design concept 3, phases 16 and 16.1): a colour,
 * a band colour, a small geometric mark and a size (24 to 30 px wide, 84 to 100
 * tall, slightly different each) for each volume number, so every spine is its
 * own. They are made up and tie to nothing in the story; the real
 * shelf will show the official spines when the real data moves in. Colour is
 * never the only signal: each spine also carries its number and its mark.
 */
const looks = [
  { base: "#2f5d62", band: "#e8d9a0", w: 26, h: 92 },
  { base: "#6b3a4a", band: "#f0c86a", w: 29, h: 100 },
  { base: "#7a5a34", band: "#f4e3b8", w: 24, h: 86 },
  { base: "#3c4f7a", band: "#cfe0ff", w: 28, h: 96 },
  { base: "#4c6b3a", band: "#e6f0b8", w: 25, h: 84 },
  { base: "#5b3f6e", band: "#f0d9ff", w: 30, h: 98 },
] as const;

const marks = [
  <circle key="circle" cx="12" cy="12" r="7" />,
  <path key="diamond" d="M12 3L21 12L12 21L3 12Z" />,
  <path key="lines" d="M5 8h14M5 12h14M5 16h14" />,
  <path key="triangle" d="M12 4L21 19H3Z" />,
  <path key="arcs" d="M4 16a8 8 0 0 1 16 0M8 16a4 4 0 0 1 8 0" />,
  <path key="wave" d="M3 12q3-6 6 0t6 0t6 0" />,
] as const;

function lookFor(volume: number) {
  const i = (((volume - 1) % looks.length) + looks.length) % looks.length;
  return { look: looks[i] ?? looks[0], mark: marks[i] ?? marks[0] };
}

/** The page transition's shared name for a finished volume's spine. */
export function spineName(volume: number): CSSProperties {
  return { viewTransitionName: `sp-vol-${String(volume)}` };
}

/** One spine: the volume's number up top, its mark below. */
export function Spine({
  volume,
  now = false,
  named = false,
}: {
  volume: number;
  now?: boolean;
  /** Takes part in the page transition (a finished volume's spine). */
  named?: boolean;
}) {
  const { look, mark } = lookFor(volume);
  const style = {
    "--base": look.base,
    "--band": look.band,
    "--sw": look.w,
    "--sh": look.h,
    ...(named ? spineName(volume) : {}),
  } as CSSProperties;
  return (
    <span className={now ? "sp-spine sp-spine--now" : "sp-spine"} style={style}>
      <span className="sp-spine-no" aria-hidden="true">
        {formatWhole(volume)}
      </span>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {mark}
      </svg>
    </span>
  );
}

// How a spine feels under the pointer and the finger (the Motion module): it
// lifts out of the shelf, and sinks back when pressed.
const lift = { type: "spring", stiffness: 300, damping: 14 } as const;

/**
 * A spine that lifts when hovered and settles when pressed. With the device's
 * reduce-motion on, it stays still.
 */
export function SpringSpine({ children }: { children: ReactNode }) {
  const still = useReducedMotion() === true;
  return (
    <m.span
      className="block"
      whileHover={still ? undefined : { y: -12 }}
      whileTap={still ? undefined : { y: -3, scale: 0.97 }}
      transition={lift}
    >
      {children}
    </m.span>
  );
}

/**
 * The seven weekday spirits are small orbs that grow a little under the pointer
 * and squash when pressed (the Motion module); the bobbing itself is CSS, on the
 * orb inside, so the two never fight over one transform.
 */
export function OrbSpring({ children }: { children: ReactNode }) {
  const still = useReducedMotion() === true;
  return (
    <m.span
      className="sp-orb-wrap"
      whileHover={still ? undefined : { scale: 1.2, y: -4 }}
      whileTap={still ? undefined : { scale: 0.85 }}
      transition={{ type: "spring", stiffness: 380, damping: 11 }}
    >
      {children}
    </m.span>
  );
}
