import { Link } from "@tanstack/react-router";
import { Icon } from "../components/icons";
import { formatCount } from "../format/format";
import { refusedIn, useOutbox, waitingIn } from "./queue";

/**
 * Home's "1 session waiting to send" chip (phase 26, picks of phase 24): sessions saved on this
 * device that the server hasn't taken yet. A refused one says so, because it needs the person.
 * Nothing when the outbox is empty. It leads to the page that lists them.
 */
export function WaitingChip() {
  const all = useOutbox();
  const refused = refusedIn(all).length;
  const waiting = waitingIn(all).length;
  if (refused === 0 && waiting === 0) return null;
  const words =
    refused > 0
      ? `${formatCount(refused, "session")} couldn’t be sent`
      : `${formatCount(waiting, "session")} waiting to send`;
  return (
    <Link
      to="/waiting"
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-edge bg-raised px-4 text-label font-medium text-text-2 outline-none hover:text-text focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <Icon name={refused > 0 ? "alert" : "clock"} size={16} className="shrink-0" />
      {words}
    </Link>
  );
}
