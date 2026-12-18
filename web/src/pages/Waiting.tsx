import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "../components/Button";
import { Icon } from "../components/icons";
import { formatCount } from "../format/format";
import { useOnline } from "../outbox/connection";
import { discard, refusedIn, sendWaiting, useOutbox, waitingIn } from "../outbox/queue";
import { entryDay, entryPages, refusalWords } from "../outbox/words";

// "Waiting to send" (phase 26, D15 N1): the sessions saved on this device that the server hasn't
// taken yet, each with its pages and the day it was logged for; one the server refused says why
// and offers Fix it and Discard. Nothing here is worked out: the pages are what was typed and
// the words of a refusal are the server's.

export function WaitingPage() {
  const all = useOutbox();
  const online = useOnline();
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  const [discarding, setDiscarding] = useState<string | null>(null);
  const waiting = waitingIn(all);
  const shown = [...refusedIn(all), ...waiting];

  async function sendNow() {
    setSending(true);
    try {
      await sendWaiting();
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-labelledby="waiting-heading" className="space-y-6">
      <div>
        <h1 id="waiting-heading" className="text-2xl font-medium">
          Waiting to send
        </h1>
        <p className="mt-2 text-muted">
          Sessions saved on this device go to the server by themselves when it can be reached.
        </p>
      </div>
      {shown.length === 0 ? (
        <p>Nothing is waiting. Everything you saved has been sent.</p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-raised">
          {shown.map((entry) => (
            <li key={entry.opId} className="space-y-2 px-4 py-3">
              <p className="font-medium">{entry.shown.title}</p>
              <p className="text-text-2">
                {entryPages(entry)} · {entryDay(entry)}
              </p>
              {entry.status === "refused" && entry.problem !== undefined ? (
                <div className="space-y-3">
                  <p className="flex items-start gap-2 text-danger-ink">
                    <Icon name="alert" size={20} className="mt-0.5 shrink-0" />
                    <span>Couldn’t send. {refusalWords(entry.problem)}</span>
                  </p>
                  {discarding === entry.opId ? (
                    <div role="group" aria-label="Discard this session" className="space-y-3">
                      <p>This session won’t be saved. Discard it?</p>
                      <div className="flex gap-3">
                        <Button
                          variant="destructive"
                          onPress={() => {
                            setDiscarding(null);
                            void discard(entry.opId);
                          }}
                        >
                          Yes, discard it
                        </Button>
                        <Button
                          onPress={() => {
                            setDiscarding(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <Button
                        variant="primary"
                        onPress={() => {
                          void navigate({ to: "/log", search: { fix: entry.opId } });
                        }}
                      >
                        Fix it
                      </Button>
                      <Button
                        onPress={() => {
                          setDiscarding(entry.opId);
                        }}
                      >
                        Discard
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="flex items-center gap-2 text-muted">
                  <Icon name="clock" size={16} className="shrink-0" />
                  Waiting to send
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {waiting.length > 0 && (
        <div className="space-y-2">
          <Button
            variant="primary"
            isPending={sending}
            isDisabled={!online}
            onPress={() => {
              void sendNow();
            }}
          >
            Send {formatCount(waiting.length, "session")} now
          </Button>
          {!online && <p className="text-muted">You’re offline. They’re sent when you’re back.</p>}
        </div>
      )}
    </section>
  );
}
