import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Schemas } from "../../api/client";
import { CoverPicture } from "../../components/CoverPicture";
import { cx } from "../../components/cx";
import { Icon, type IconName } from "../../components/icons";
import { formatWhole } from "../../format/format";

type State = Schemas["VolumeState"];

/** Which of the six invented looks a volume has: the ones its spine has on Home's shelf. */
export function look(volume: number): CSSProperties {
  const n = String(((volume - 1) % 6) + 1);
  return {
    "--base": `var(--spine-${n})`,
    "--mark": `var(--spine-${n}-band)`,
  } as CSSProperties;
}

/**
 * A book on the shelf: the real spine's picture when the server sent one, else (or when it can't
 * be loaded) an invented one. The next volume is a plain book.
 */
export function Book({ volume, state, image }: { volume: number; state: State; image?: string }) {
  const [broken, setBroken] = useState<string>();
  const plain = state === "next";
  if (!plain && image !== undefined && image !== broken) {
    return (
      <img
        className="vl-spine"
        src={image}
        alt=""
        onError={() => {
          setBroken(image);
        }}
      />
    );
  }
  return (
    <span
      className={cx("vl-spine", plain ? "vl-spine-plain" : "vl-spine-made")}
      style={plain ? undefined : look(volume)}
    >
      <span className="vl-no">{formatWhole(volume)}</span>
    </span>
  );
}

/** A volume's cover: its picture, or a plain face in its spine's colour. Decoration only. */
export function VolumeCover({
  volume,
  state,
  cover,
  className,
}: {
  volume: number;
  state: State;
  cover: Schemas["Cover"];
  className?: string;
}) {
  const begun = state === "finished" || state === "reading";
  return (
    <span
      aria-hidden="true"
      className={cx("vl-cover", !begun && "vl-cover-plain", className)}
      style={begun ? look(volume) : undefined}
    >
      <CoverPicture
        src={cover.shown ? cover.image : undefined}
        fallback={<span className="vl-cover-band" />}
      />
    </span>
  );
}

/** The spirit ribbon of a volume being read; the words beside it say the same. */
export function Progress({ fill, className }: { fill: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("vl-track", className)}
      style={{ "--fill": fill } as CSSProperties}
    >
      <span className="vl-fill" />
    </span>
  );
}

/** A volume's state as a mark; its word always stands beside it. */
export function Dot({ state }: { state: State }) {
  return <span aria-hidden="true" className={cx("vl-dot", `vl-dot-${state}`)} />;
}

/** When a part of the page comes in: its place in the order. */
export function rise(i: number): CSSProperties {
  return { "--vl-i": i } as CSSProperties;
}

/** A line that opens what is under it: an arc, More details. */
export function Fold({
  title,
  line,
  open,
  onToggle,
  id,
  current = false,
  children,
}: {
  title: string;
  line: string;
  open: boolean;
  onToggle: () => void;
  id: string;
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <h2 className="vl-fold">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <span className={cx("vl-fold-title", (open || current) && "vl-fold-on")}>{title}</span>
          <span className="vl-fold-line">{line}</span>
          <span aria-hidden="true" className="vl-chevron" />
        </button>
      </h2>
      <div id={id} hidden={!open}>
        {open && <div className="vl-fold-in">{children}</div>}
      </div>
    </>
  );
}

/** One line of a ⋮ menu; `off` keeps it readable and says why. */
export function MenuButton({
  icon,
  off = false,
  why,
  onPress,
  autoFocus,
  children,
}: {
  icon: IconName;
  off?: boolean;
  why?: string;
  onPress?: () => void;
  autoFocus?: boolean;
  children: string;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // The menu has just opened from its button: the first choice takes the focus.
  useEffect(() => {
    if (autoFocus === true) button.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  return (
    <button
      ref={button}
      type="button"
      aria-disabled={off ? "true" : undefined}
      className={cx("vl-menu-item", off && "vl-off")}
      onClick={off ? undefined : onPress}
    >
      <Icon name={icon} />
      <span>{children}</span>
      {why !== undefined && <span className="vl-why">{why}</span>}
    </button>
  );
}
