import { m, useReducedMotion } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import { Picture } from "../../components/Picture";
import { formatWhole } from "../../format/format";

/**
 * The shelf's invented spines (design concept 3, phases 16 and 16.1; the colours are tokens
 * since phase 29): a size (24 to 30 px wide, 84 to 100 tall, slightly different each), a
 * colour, a band colour and a small geometric mark for each volume number, so every spine is
 * its own. They are made up and tie to nothing in the story; a volume with a real spine
 * (phase 39.1) shows its picture instead. Colour is never the only signal: each spine
 * also carries its number and its mark, and the API's label names it for a screen reader.
 */
const looks = [
  { w: 26, h: 92 },
  { w: 29, h: 100 },
  { w: 24, h: 86 },
  { w: 28, h: 96 },
  { w: 25, h: 84 },
  { w: 30, h: 98 },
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
  return { look: looks[i] ?? looks[0], mark: marks[i] ?? marks[0], n: i + 1 };
}

/**
 * One spine: the real one's picture when the server sent its address, else (or when it can't be
 * loaded) the invented one, with the volume's number up top and its mark below. A side story
 * (volume 0) has the words the server sent, "EX 1", or only its mark.
 */
export function Spine({
  volume,
  now = false,
  image,
  text,
}: {
  volume: number;
  now?: boolean;
  image?: string;
  text?: string;
}) {
  const { look, mark, n } = lookFor(volume);
  const style = {
    "--base": `var(--spine-${String(n)})`,
    "--band": `var(--spine-${String(n)}-band)`,
    "--sw": look.w,
    "--sh": look.h,
  } as CSSProperties;
  const drawn = (
    <span
      className={now ? "hm-spine hm-spine--now" : "hm-spine"}
      data-text={text === undefined ? undefined : ""}
      style={style}
    >
      <span className="hm-spine-no" aria-hidden="true">
        {volume === 0 ? text : formatWhole(volume)}
      </span>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {mark}
      </svg>
    </span>
  );
  return (
    <Picture
      className={now ? "hm-spine-real hm-spine--now" : "hm-spine-real"}
      src={image}
      fallback={drawn}
    />
  );
}

// How a spine feels under the pointer and the finger (the Motion module): it lifts out of the
// shelf, and sinks back when pressed.
const lift = { type: "spring", stiffness: 300, damping: 14 } as const;

/** A spine that lifts when hovered and settles when pressed; still when the device reduces motion. */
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
 * The weekday lights react to the pointer through the Motion module (a small grow and press).
 * Their slow float is plain CSS on the inner element, so the two never share one transform.
 */
export function OrbSpring({ children }: { children: ReactNode }) {
  const still = useReducedMotion() === true;
  return (
    <m.span
      className="hm-orb-wrap"
      whileHover={still ? undefined : { scale: 1.2, y: -4 }}
      whileTap={still ? undefined : { scale: 0.85 }}
      transition={{ type: "spring", stiffness: 380, damping: 11 }}
    >
      {children}
    </m.span>
  );
}
