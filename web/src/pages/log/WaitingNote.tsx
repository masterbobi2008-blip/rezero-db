import { Icon } from "../../components/icons";
import { formatCount } from "../../format/format";
import { entryDay, entryPages } from "../../outbox/words";
import type { Entry } from "../../sw/outbox";

/**
 * "1 session waiting to send: Pages 121–130 · 19 Dec 2026" above the form (phase 26): the
 * server's "Pages from" doesn't know about a session still on the device, so the page says so.
 */
export function WaitingNote({ entries }: { entries: readonly Entry[] }) {
  return (
    <div role="status" className="flex items-start gap-2.5 text-text-2">
      <Icon name="clock" size={20} className="mt-0.5 shrink-0" />
      <div>
        <p>{formatCount(entries.length, "session")} waiting to send:</p>
        <ul>
          {entries.map((entry) => (
            <li key={entry.opId}>
              {entryPages(entry)} · {entryDay(entry)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
