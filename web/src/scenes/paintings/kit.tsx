import type { CSSProperties, ReactNode } from "react";
import "./loops.css";

// The drawing kit the twelve scenes share (design concept 3, phase 16): a seeded
// whole-number generator (nothing random, nothing rounded: every scene paints
// the same picture each time), soft gradients, rolling ridges, and a few
// hand-made trees. Pure shapes: no story, no photo, no official art.
//
// The motion classes (`sc-twinkle`, `sc-fall`, …) live in spirit.css; a scene
// only picks one and sets its pace through CSS variables (`motion()`).

/** The scene's canvas is 1600 × 1000; the phone shows a slice around the subject. */
export const W = 1600;
export const H = 1000;

/** A seeded generator of whole numbers: `r(n)` is always 0 to n − 1. */
export function rng(seed: number): (n: number) => number {
  let s = (seed % 2147483646) + 1;
  return (n) => {
    s = (s * 16807) % 2147483647;
    return s % n;
  };
}

/** A part of a number in whole percents: `pc(150, 5)` is 7.5. */
export function pc(value: number, percent: number): number {
  return (value * percent) / 100;
}

/** Sixteen points around a circle, in hundredths: for scalloped crowns and rings. */
const ring: readonly (readonly [number, number])[] = [
  [100, 0],
  [92, 38],
  [71, 71],
  [38, 92],
  [0, 100],
  [-38, 92],
  [-71, 71],
  [-92, 38],
  [-100, 0],
  [-92, -38],
  [-71, -71],
  [-38, -92],
  [0, -100],
  [38, -92],
  [71, -71],
  [92, -38],
];

export function around(i: number): readonly [number, number] {
  return ring[((i % 16) + 16) % 16] ?? [0, 0];
}

/** CSS variables for a motion class: `motion({ dur: 9, del: -4, dx: -120 })`. */
export function motion(vars: {
  dur?: number;
  del?: number;
  dx?: number;
  dy?: number;
  rot?: number;
  o?: number;
}): CSSProperties {
  const style: Record<string, string> = {};
  if (vars.dur !== undefined) style["--dur"] = `${String(vars.dur)}s`;
  if (vars.del !== undefined) style["--del"] = `${String(vars.del)}s`;
  if (vars.dx !== undefined) style["--dx"] = `${String(vars.dx)}px`;
  if (vars.dy !== undefined) style["--dy"] = `${String(vars.dy)}px`;
  if (vars.rot !== undefined) style["--rot"] = `${String(vars.rot)}deg`;
  if (vars.o !== undefined) style["--o"] = String(vars.o);
  return style;
}

/** The canvas every scene draws on. Decoration only, hidden from screen readers. */
export function Canvas({ children }: { children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${String(W)} ${String(H)}`} aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

type Stop = readonly [offset: number, color: string, opacity?: number];

function stops(list: readonly Stop[]) {
  return list.map(([offset, color, opacity]) => (
    <stop
      key={offset}
      offset={offset}
      stopColor={color}
      {...(opacity === undefined ? {} : { stopOpacity: opacity })}
    />
  ));
}

/** A top-to-bottom gradient (the default), or a slanted one. */
export function Linear({
  id,
  list,
  x2 = 0,
  y2 = 1,
}: {
  id: string;
  list: readonly Stop[];
  x2?: number;
  y2?: number;
}) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={x2} y2={y2}>
      {stops(list)}
    </linearGradient>
  );
}

/** A round glow: opaque in the middle, gone at the edge, with no filter to repaint. */
export function Radial({ id, list }: { id: string; list: readonly Stop[] }) {
  return <radialGradient id={id}>{stops(list)}</radialGradient>;
}

/** The soft edge of a ridge or a mist bank: a gradient of one colour fading out. */
export function Soft({ id, color, o = 1 }: { id: string; color: string; o?: number }) {
  return (
    <radialGradient id={id}>
      <stop offset="0" stopColor={color} stopOpacity={o} />
      <stop offset="0.55" stopColor={color} stopOpacity={o * 0.5} />
      <stop offset="1" stopColor={color} stopOpacity="0" />
    </radialGradient>
  );
}

/**
 * Rolling hills as one closed path: a height every 200 units, joined by
 * curves that leave each point level, so the line has no corners.
 */
export function ridge(seed: number, base: number, amp: number, floor = 1100): string {
  return `M-100 ${String(floor)}L${ridgeLine(seed, base, amp).slice(1)}L1700 ${String(floor)}Z`;
}

/** The same rolling line as `ridge`, open: for strokes that follow a hill (vine rows). */
export function ridgeLine(seed: number, base: number, amp: number): string {
  const r = rng(seed);
  const ys = Array.from({ length: 10 }, () => base + r(2 * amp + 1) - amp);
  let d = `M-100 ${String(ys[0] ?? base)}`;
  for (let i = 1; i < ys.length; i++) {
    const from = ys[i - 1] ?? base;
    const to = ys[i] ?? base;
    const x = -100 + 200 * i;
    d += `C${String(x - 100)} ${String(from)} ${String(x - 100)} ${String(to)} ${String(x)} ${String(to)}`;
  }
  return d;
}

/** A soft cloud made of a few overlapping ovals, with a shaded underside. */
export function Cloud({
  x,
  y,
  s = 100,
  fill = "#ffffff",
  shade = "#c9d8ea",
  o = 1,
}: {
  x: number;
  y: number;
  s?: number;
  fill?: string;
  shade?: string;
  o?: number;
}) {
  return (
    <g transform={`translate(${String(x)} ${String(y)}) scale(${String(s / 100)})`} opacity={o}>
      <ellipse cx="0" cy="14" rx="150" ry="30" fill={shade} />
      <ellipse cx="-70" cy="0" rx="85" ry="34" fill={fill} />
      <ellipse cx="62" cy="2" rx="95" ry="36" fill={fill} />
      <ellipse cx="-8" cy="-22" rx="72" ry="38" fill={fill} />
      <ellipse cx="-38" cy="-8" rx="60" ry="30" fill="#ffffff" opacity="0.5" />
    </g>
  );
}

/** Pinpoint stars; every third one twinkles at its own pace. */
export function Stars({
  seed,
  count,
  x0 = 0,
  x1 = W,
  y0 = 0,
  y1 = 400,
  fill = "#f4eedf",
  big = 3,
}: {
  seed: number;
  count: number;
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
  fill?: string;
  big?: number;
}) {
  const r = rng(seed);
  return (
    <g fill={fill}>
      {Array.from({ length: count }, (_, i) => {
        const cx = x0 + r(x1 - x0);
        const cy = y0 + r(y1 - y0);
        const rad = (1 + r(big * 10)) / 10 + 0.6;
        const twinkles = i % 3 === 0;
        return (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={rad}
            opacity={twinkles ? undefined : 0.45 + r(50) / 100}
            className={twinkles ? "sc-twinkle" : undefined}
            style={twinkles ? motion({ dur: 3 + r(5), del: -r(8) }) : undefined}
          />
        );
      })}
    </g>
  );
}

/**
 * Things that fall or float (petals, leaves, snow, drops): each starts at its
 * own place and its own moment in the loop, so the field is never in step.
 */
export function Fall({
  seed,
  count,
  x0,
  x1,
  y0,
  y1,
  dx,
  dy,
  dur,
  rot = 0,
  o = 1,
  children,
}: {
  seed: number;
  count: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  dx: number;
  dy: number;
  dur: number;
  rot?: number;
  o?: number;
  children: (i: number, r: (n: number) => number) => ReactNode;
}) {
  const r = rng(seed);
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const x = x0 + r(x1 - x0);
        const y = y0 + r(y1 - y0);
        const pace = dur + r(Math.max(1, pc(dur, 40)));
        return (
          <g
            key={i}
            className="sc-fall"
            style={motion({ dur: pace, del: -r(pace), dx, dy, rot, o })}
          >
            <g transform={`translate(${String(x)} ${String(y)})`}>{children(i, r)}</g>
          </g>
        );
      })}
    </>
  );
}

// --- Trees ---------------------------------------------------------------------

interface Leafy {
  x: number;
  /** The foot of the trunk. */
  y: number;
  /** The tree's whole height. */
  h: number;
  seed: number;
  /** Shadow side, middle, lit side. */
  leaf: readonly [string, string, string];
  trunk?: string;
}

/**
 * A broadleaf tree: a tapering trunk with a scalloped crown, shaded and lit.
 * `wide` stretches the crown (a beech's dome, in percent); `frill` rings it
 * with small lobes (a maple's ragged edge).
 */
export function Broad({
  x,
  y,
  h,
  seed,
  leaf,
  trunk = "#4a3826",
  wide = 100,
  frill = false,
}: Leafy & { wide?: number; frill?: boolean }) {
  const r = rng(seed);
  const cy = y - pc(h, 64);
  const rx = pc(pc(h, 34), wide);
  const ry = pc(h, 30);
  const lobe = pc(h, 17);
  const [dark, mid, lit] = leaf;
  const tw = Math.max(3, pc(h, 4));
  return (
    <g>
      <path
        d={`M${String(x - tw)} ${String(y)}L${String(x - tw / 2)} ${String(cy + pc(h, 10))}L${String(x + tw / 2)} ${String(cy + pc(h, 10))}L${String(x + tw)} ${String(y)}Z`}
        fill={trunk}
      />
      <ellipse cx={x} cy={cy + pc(h, 2)} rx={pc(rx, 88)} ry={pc(ry, 84)} fill={dark} />
      {Array.from({ length: 16 }, (_, i) => {
        const [ax, ay] = around(i);
        return (
          <circle
            key={`d${String(i)}`}
            cx={x + pc(rx, ax * 0.9)}
            cy={cy + pc(ry, ay * 0.9) + pc(h, 3)}
            r={lobe + r(Math.max(1, pc(lobe, 30)))}
            fill={dark}
          />
        );
      })}
      {frill &&
        Array.from({ length: 16 }, (_, i) => {
          const [ax, ay] = around(i);
          return (
            <circle
              key={`f${String(i)}`}
              cx={x + pc(rx, ax * 1.08)}
              cy={cy + pc(ry, ay * 1.08) + pc(h, 2)}
              r={pc(lobe, 52) + r(Math.max(1, pc(lobe, 20)))}
              fill={i % 2 === 0 ? dark : mid}
            />
          );
        })}
      {Array.from({ length: 12 }, (_, i) => {
        const [ax, ay] = around(i * 4 + 1);
        return (
          <circle
            key={`m${String(i)}`}
            cx={x + pc(rx, ax * 0.62)}
            cy={cy + pc(ry, ay * 0.62) - pc(h, 2)}
            r={pc(lobe, 82) + r(Math.max(1, pc(lobe, 24)))}
            fill={mid}
          />
        );
      })}
      {Array.from({ length: 8 }, (_, i) => {
        const [ax, ay] = around(10 + (i % 6));
        return (
          <circle
            key={`l${String(i)}`}
            cx={x + pc(rx, ax * 0.5) - pc(h, 3) + r(pc(h, 6))}
            cy={cy + pc(ry, ay * 0.5) - pc(h, 5)}
            r={pc(lobe, 54) + r(Math.max(1, pc(lobe, 24)))}
            fill={lit}
            opacity="0.72"
          />
        );
      })}
    </g>
  );
}

/** A conifer: stacked skirts, shaded on the right, lit on the left, snow optional. */
export function Spruce({
  x,
  y,
  h,
  fill,
  lit,
  snow,
  tiers = 6,
}: {
  x: number;
  y: number;
  h: number;
  fill: string;
  lit: string;
  snow?: string;
  tiers?: number;
}) {
  const th = pc(h, 100 / tiers + 9);
  return (
    <g>
      <rect x={x - pc(h, 2.5)} y={y - pc(h, 8)} width={pc(h, 5)} height={pc(h, 8)} fill="#3a2a1e" />
      {Array.from({ length: tiers }, (_, t) => {
        const top = y - h + (t * (h - pc(h, 8))) / tiers;
        const w = pc(h, 9 + t * (36 / tiers));
        const base = top + th;
        return (
          <g key={t}>
            <path
              d={`M${String(x)} ${String(top)}L${String(x + w)} ${String(base)}Q${String(x)} ${String(base - pc(th, 22))} ${String(x - w)} ${String(base)}Z`}
              fill={fill}
            />
            <path
              d={`M${String(x)} ${String(top)}L${String(x - w)} ${String(base)}Q${String(x - w / 2)} ${String(base - pc(th, 14))} ${String(x - pc(w, 8))} ${String(base - pc(th, 18))}Z`}
              fill={lit}
              opacity="0.7"
            />
            {snow !== undefined && (
              <path
                d={`M${String(x)} ${String(top)}L${String(x + pc(w, 80))} ${String(top + pc(th, 78))}Q${String(x + pc(w, 40))} ${String(top + pc(th, 52))} ${String(x)} ${String(top + pc(th, 62))}Q${String(x - pc(w, 40))} ${String(top + pc(th, 52))} ${String(x - pc(w, 80))} ${String(top + pc(th, 78))}Z`}
                fill={snow}
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

/** A tall narrow tree (a poplar, or a birch's gold crown): ovals up a slim stem. */
export function Slender({
  x,
  y,
  h,
  seed,
  leaf,
  trunk = "#f1eee6",
  marks = false,
}: Leafy & { marks?: boolean }) {
  const r = rng(seed);
  const [dark, mid, lit] = leaf;
  const tw = Math.max(2, pc(h, 3));
  return (
    <g>
      <rect x={x - tw} y={y - pc(h, 56)} width={tw * 2} height={pc(h, 56)} fill={trunk} />
      {marks &&
        Array.from({ length: 6 }, (_, i) => (
          <rect
            key={i}
            x={x - tw}
            y={y - pc(h, 8 + i * 8) - r(6)}
            width={tw * 2}
            height={Math.max(2, pc(h, 1.6))}
            fill="#3a3a3a"
            opacity="0.7"
          />
        ))}
      <ellipse cx={x} cy={y - pc(h, 62)} rx={pc(h, 17)} ry={pc(h, 38)} fill={dark} />
      <ellipse cx={x - pc(h, 3)} cy={y - pc(h, 64)} rx={pc(h, 13)} ry={pc(h, 33)} fill={mid} />
      <ellipse cx={x - pc(h, 6)} cy={y - pc(h, 70)} rx={pc(h, 7)} ry={pc(h, 22)} fill={lit} />
      <ellipse cx={x + pc(h, 9)} cy={y - pc(h, 50)} rx={pc(h, 8)} ry={pc(h, 17)} fill={mid} />
      <ellipse cx={x - pc(h, 10)} cy={y - pc(h, 46)} rx={pc(h, 8)} ry={pc(h, 15)} fill={dark} />
    </g>
  );
}

/** Wind-bent grass, as short strokes at the given places. */
export function Grass({
  seed,
  count,
  x0,
  x1,
  y0,
  y1,
  len,
  color,
  sway = true,
}: {
  seed: number;
  count: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  len: number;
  color: string;
  sway?: boolean;
}) {
  const r = rng(seed);
  return (
    <g stroke={color} strokeWidth="2.4" strokeLinecap="round" fill="none">
      {Array.from({ length: count }, (_, i) => {
        const x = x0 + r(x1 - x0);
        const y = y0 + r(y1 - y0);
        const l = pc(len, 60 + r(60));
        const lean = r(14) - 7;
        const d = `M${String(x)} ${String(y)}Q${String(x + lean / 2)} ${String(y - l / 2)} ${String(x + lean)} ${String(y - l)}`;
        return (
          <path
            key={i}
            d={d}
            className={sway && i % 2 === 0 ? "sc-sway" : undefined}
            style={sway && i % 2 === 0 ? motion({ dur: 4 + r(4), del: -r(6) }) : undefined}
          />
        );
      })}
    </g>
  );
}

/** A low bush: a few round lumps, shaded below and lit above. */
export function Bush({
  x,
  y,
  w,
  leaf,
}: {
  x: number;
  y: number;
  w: number;
  leaf: readonly [string, string, string];
}) {
  const [dark, mid, lit] = leaf;
  return (
    <g>
      <ellipse cx={x} cy={y} rx={pc(w, 52)} ry={pc(w, 22)} fill={dark} />
      <circle cx={x - pc(w, 24)} cy={y - pc(w, 12)} r={pc(w, 26)} fill={mid} />
      <circle cx={x + pc(w, 20)} cy={y - pc(w, 14)} r={pc(w, 28)} fill={mid} />
      <circle cx={x - pc(w, 2)} cy={y - pc(w, 28)} r={pc(w, 26)} fill={lit} />
      <circle cx={x - pc(w, 14)} cy={y - pc(w, 34)} r={pc(w, 12)} fill="#ffffff" opacity="0.18" />
    </g>
  );
}

/** Small flowers scattered over a meadow, in the given colours. */
export function Flowers({
  seed,
  count,
  x0,
  x1,
  y0,
  y1,
  colors,
  size = 5,
}: {
  seed: number;
  count: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  colors: readonly string[];
  size?: number;
}) {
  const r = rng(seed);
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const y = y0 + r(y1 - y0);
        // Nearer (lower) flowers are bigger.
        const near = Math.max(1, y1 - y0);
        const tier = y - y0 > (2 * near) / 3 ? 12 : y - y0 > near / 3 ? 9 : 6;
        const rad = pc(size, tier * 10);
        return (
          <circle
            key={i}
            cx={x0 + r(x1 - x0)}
            cy={y}
            r={rad}
            fill={colors[i % colors.length] ?? "#ffffff"}
          />
        );
      })}
    </g>
  );
}
