import type { ReactNode } from "react";
import { Icon } from "../components/icons";
import { cx } from "../components/cx";
import { useOnline } from "../outbox/connection";

/**
 * The offline banner (phase 26, D14 FBK-3 and D15 N1): shown while the server can't be reached,
 * and nothing otherwise. Words follow `docs/voice-and-tone.md`.
 */
export function OfflineBanner({
  className,
  force = false,
  children,
}: {
  className?: string;
  force?: boolean;
  /** A page's own words in place of the usual ones (the Side content list, phase 31). */
  children?: ReactNode;
}) {
  // `force` shows it whatever the connection: the Daily Log's sample "Offline" state (phase 27).
  if (useOnline() && !force) return null;
  return (
    <div
      role="status"
      className={cx(
        "flex items-center gap-2.5 rounded-xl border border-edge bg-raised px-4 py-3 text-text-2",
        className,
      )}
    >
      <Icon name="wifi-off" size={20} className="shrink-0" />
      <span>
        {children ??
          "You’re offline. Sessions you save wait on this device and are sent when you’re back."}
      </span>
    </div>
  );
}
