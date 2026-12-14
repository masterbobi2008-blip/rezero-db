import type { CSSProperties } from "react";
import { ProgressBar } from "react-aria-components/ProgressBar";
import { cx } from "./cx";

export interface RibbonProps {
  /** Pages (or chapters) done and in all, exactly as the API sends them. React never works out the share. */
  done: number;
  total: number;
  /** What it measures, for screen readers: "Reading progress". */
  label: string;
  /** The words for the numbers, made by `format.ts` ("40 of 180 pages"): heard by screen readers, and shown with `showValue`. */
  valueText: string;
  /** A volume's ribbon is 8 px; a chapter's is a thinner 6 px. */
  size?: "volume" | "chapter";
  showValue?: boolean;
}

/**
 * The progress ribbon (05 section 5): a track the colours of the seven spirit
 * lights run along, with a cover in the track's own colour that slides off it as
 * far as the share done. The browser works the share out from `--done` and
 * `--total` (as concept 3's bar does), so React does no maths. It fills from
 * empty when it first appears; the device's reduce-motion makes that instant.
 */
export function Ribbon({
  done,
  total,
  label,
  valueText,
  size = "volume",
  showValue = false,
}: RibbonProps) {
  // A ribbon with nothing to measure stays empty: a zero total would divide by zero in CSS.
  const measured = total > 0 ? total : 1;
  const style = { "--done": done, "--total": measured } as CSSProperties;
  return (
    <ProgressBar
      value={done}
      minValue={0}
      maxValue={measured}
      aria-label={label}
      valueLabel={valueText}
      style={style}
      className="flex flex-col gap-1 [--p:calc(var(--done)/var(--total))]"
    >
      <div
        className={cx(
          "relative overflow-hidden rounded-full border border-line bg-ground",
          size === "volume" ? "h-2" : "h-1.5",
        )}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-r from-spirit-1 via-spirit-4 to-spirit-7"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 translate-x-[calc(var(--p)*100%)] bg-ground transition-[translate] duration-(--dur-reveal) ease-glide starting:translate-x-0"
        />
      </div>
      {showValue && (
        <span className="text-label text-text-2 transition-opacity duration-(--dur-reveal) starting:opacity-0">
          {valueText}
        </span>
      )}
    </ProgressBar>
  );
}
