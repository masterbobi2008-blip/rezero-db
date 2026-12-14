import type { Schemas } from "../api/client";
import { StatusIcon, statusWords } from "./StatusIcon";

/** A status as its icon and its word, side by side (for a place with room). */
export function StatusChip({ status }: { status: Schemas["StoryStatus"] }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-label font-medium text-text-2">
      <StatusIcon status={status} decorative />
      {statusWords[status]}
    </span>
  );
}
