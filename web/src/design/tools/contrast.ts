// Colour maths for the design tokens (phase 17). Tooling only: the token
// generator and its tests use it; no page imports it, so none of it reaches the
// app's bundle. WCAG 2.x contrast, the one the AA rules (D10 G1) are written in.

/** A colour as three sRGB channels, 0 to 255 each. */
export type Rgb = readonly [number, number, number];

/** "#rrggbb" (any case) to channels. Throws on anything else: tokens are data we write. */
export function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex);
  if (m === null) throw new Error(`Not a #rrggbb colour: ${hex}`);
  return [
    Number.parseInt(m[1] ?? "", 16),
    Number.parseInt(m[2] ?? "", 16),
    Number.parseInt(m[3] ?? "", 16),
  ];
}

/** Channels (0 to 255, may be fractional) to "#rrggbb", each channel rounded and clamped. */
export function toHex(rgb: Rgb): string {
  // Colour maths, not a number the app shows: the one place rounding is right.
  const channel = (v: number) =>
    Math.min(255, Math.max(0, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(rgb[0])}${channel(rgb[1])}${channel(rgb[2])}`;
}

/** One sRGB channel (0 to 255) to linear light (0 to 1). */
export function toLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Linear light (0 to 1) back to one sRGB channel (0 to 255). */
export function fromLinear(linear: number): number {
  const c = Math.min(1, Math.max(0, linear));
  return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** WCAG contrast ratio, 1 to 21, unrounded. The order of the two colours doesn't matter. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** A ratio as text for people: truncated, never rounded up, so "4.5:1" always means at least 4.5. */
export function ratioText(ratio: number): string {
  const text = new Intl.NumberFormat("en", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    roundingMode: "trunc",
  }).format(ratio);
  return `${text}:1`;
}
