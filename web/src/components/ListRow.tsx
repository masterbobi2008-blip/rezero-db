import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import { cx } from "./cx";

export type Density = "comfortable" | "compact";

export interface ListRowProps {
  /** 56 px (comfortable, the default) or 44 px (compact). A phone's card ignores it and grows to two lines. */
  density?: Density;
  /** A `StatusIcon`, if the list has statuses. */
  status?: ReactNode;
  name: ReactNode;
  /** Quiet words after the name; on a phone they drop to a second line. */
  details?: ReactNode;
  /** A `ScoreChip`. */
  chip?: ReactNode;
  /** Makes the whole row one button (a row that opens something). */
  onPress?: () => void;
}

const grid =
  "grid w-full items-center gap-x-3 gap-y-0.5 text-left " +
  "grid-cols-[auto_minmax(0,2fr)_minmax(0,3fr)_auto] max-[700px]:grid-cols-[auto_minmax(0,1fr)_auto]";

/**
 * One row of a list (05 section 5): a rounded 12 px box with a status, a name,
 * its details and a chip. On a phone it becomes a two-line card: the name and the
 * chip on top, the details under the name. One style for every list.
 */
export function ListRow({
  density = "comfortable",
  status,
  name,
  details,
  chip,
  onPress,
}: ListRowProps) {
  const box = cx(
    "rounded-xl border border-line bg-raised px-4 transition-[translate,border-color] duration-(--dur-hover) ease-spring",
    density === "comfortable" ? "min-h-14 py-2" : "min-h-11 py-1",
    "max-[700px]:min-h-14 max-[700px]:py-2",
  );
  const cells = (
    <>
      <span className="flex items-center max-[700px]:row-start-1">{status}</span>
      <span className="min-w-0 truncate text-body font-medium max-[700px]:row-start-1">{name}</span>
      <span className="min-w-0 truncate text-body text-text-2 max-[700px]:col-span-2 max-[700px]:col-start-2 max-[700px]:row-start-2 max-[700px]:text-label">
        {details}
      </span>
      <span className="flex items-center justify-end max-[700px]:col-start-3 max-[700px]:row-start-1">
        {chip}
      </span>
    </>
  );
  return (
    <li>
      {onPress === undefined ? (
        <div className={cx(box, grid)}>{cells}</div>
      ) : (
        <Button
          onPress={onPress}
          className={cx(
            box,
            grid,
            "cursor-default data-hovered:border-edge motion-safe:data-hovered:-translate-y-0.5 motion-safe:data-pressed:translate-y-0",
          )}
        >
          {cells}
        </Button>
      )}
    </li>
  );
}

/** The list that holds rows: 6 px apart. */
export function RowList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="flex flex-col gap-1.5">
      {children}
    </ul>
  );
}
