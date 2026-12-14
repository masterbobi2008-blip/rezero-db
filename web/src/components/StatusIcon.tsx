import type { Schemas } from "../api/client";
import { cx } from "./cx";
import { HoverLabel } from "./HoverLabel";
import { Icon, type IconName } from "./icons";

// Status has no colour of its own (05 section 5): a tick for Completed, a half
// circle for Reading, a hollow circle for Upcoming, a dash for Bypassed and a
// cross for Dropped, each with its word for screen readers and the hover label.
// Only "Reading" borrows the accent colour, as the spec says.

type Status = Schemas["StoryStatus"];

export const statusWords: Record<Status, string> = {
  upcoming: "Upcoming",
  reading: "Reading",
  completed: "Completed",
  bypassed: "Bypassed",
  dropped: "Dropped",
};

const statusIcon: Record<Status, IconName> = {
  upcoming: "status-upcoming",
  reading: "status-reading",
  completed: "status-completed",
  bypassed: "status-bypassed",
  dropped: "status-dropped",
};

export interface StatusIconProps {
  status: Status;
  /** Hide it from screen readers where the word is already written beside it. */
  decorative?: boolean;
}

export function StatusIcon({ status, decorative = false }: StatusIconProps) {
  const icon = (
    <Icon
      name={statusIcon[status]}
      size={22}
      label={decorative ? undefined : statusWords[status]}
      className={cx(status === "reading" && "text-action-ink")}
    />
  );
  return decorative ? icon : <HoverLabel text={statusWords[status]}>{icon}</HoverLabel>;
}
