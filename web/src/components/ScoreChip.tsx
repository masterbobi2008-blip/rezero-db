import type { Schemas } from "../api/client";
import { cx } from "./cx";
import { HoverLabel } from "./HoverLabel";

// The seven bands' classes, written out in full so Tailwind finds them. The
// colours come from the theme (bg-band-N, its number's ink, and an outline that
// Light needs because its fills are under 3:1 on pale surfaces).
const bandClass: Record<number, string> = {
  1: "bg-band-1 text-band-1-ink",
  2: "bg-band-2 text-band-2-ink",
  3: "bg-band-3 text-band-3-ink",
  4: "bg-band-4 text-band-4-ink",
  5: "bg-band-5 text-band-5-ink",
  6: "bg-band-6 text-band-6-ink",
  7: "bg-band-7 text-band-7-ink",
};

export interface ScoreChipProps {
  /** The score exactly as the API sends it: the shown text and its band. React never works out a band (D7). */
  score: Schemas["Score"];
  size?: "regular" | "compact";
  /** False inside a button whose own name already says the band (a name plate). */
  hint?: boolean;
}

/**
 * A score chip. It always shows the number; the band's name ("Score band
 * 5–5.99", the API's own label, never a colour word) is its screen-reader name
 * and its hover label (A11Y-3). A filled pill is for scores only.
 */
export function ScoreChip({ score, size = "regular", hint = true }: ScoreChipProps) {
  const { shown, band } = score;
  const chip = (
    <span
      role="img"
      aria-label={`Score ${shown}, ${band.label}`}
      className={cx(
        "inline-flex items-center justify-center rounded-full border-2 border-band-outline font-medium tabular-nums",
        bandClass[band.number] ?? "bg-raised text-text",
        size === "regular" ? "min-h-8 min-w-14 px-3 text-body" : "min-h-6 min-w-11 px-2 text-label",
      )}
    >
      <span aria-hidden="true">{shown}</span>
    </span>
  );
  return hint ? <HoverLabel text={band.label}>{chip}</HoverLabel> : chip;
}
