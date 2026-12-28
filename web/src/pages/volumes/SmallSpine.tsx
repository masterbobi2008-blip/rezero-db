import { cx } from "../../components/cx";
import { Picture } from "../../components/Picture";
import { formatWhole } from "../../format/format";
import { look } from "./parts";
import "./small-spine.css";

/**
 * A volume's spine, small (phase 49): the real one where the server sent it, else its invented
 * look, with the volume's number at the foot. Its size comes from `--spine-w` and `--spine-h`.
 * Decoration only: what it stands for is said beside it.
 */
export function SmallSpine({
  volume,
  image,
  reading = false,
  className,
}: {
  volume: number;
  image?: string;
  reading?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx("ss-spine", reading && "ss-reading", className)}
      style={look(volume)}
    >
      <Picture className="ss-real" src={image} fallback={<span className="ss-made" />} />
      <span className="ss-no">{formatWhole(volume)}</span>
    </span>
  );
}
