import { useAsOf } from "../api/kept";
import { formatAsOf } from "../format/format";

/**
 * "As of 19 Dec 2026, 14:05" under a page's heading when what it shows is the copy kept on the
 * device because the server couldn't be reached (phase 26, D15 N5). Nothing when it is live.
 */
export function AsOf({ queryKey }: { queryKey: readonly unknown[] }) {
  const at = useAsOf(queryKey);
  if (at === undefined) return null;
  return (
    <p role="status" className="text-label text-muted">
      {formatAsOf(at)}
    </p>
  );
}
