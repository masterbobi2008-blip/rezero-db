import { useState } from "react";
import type { SessionView } from "../api/client";
import { Button } from "../components/Button";
import { formatCount, formatTime } from "../format/format";

/** The sessions saved on this device and not yet taken by the server (phase 26, D15 N1). */
export interface WaitingSessions {
  count: number;
  online: boolean;
  /** Tries to send them now. */
  sendNow: () => Promise<void>;
  /** Deletes them from this device. */
  discard: () => Promise<void>;
}

/**
 * The account page (phase 12): who is signed in, on which devices, and the
 * two ways out. "Sign out everywhere" asks first and ends this device too.
 * With sessions still waiting on this device, signing out asks again, because
 * it deletes them (phase 26).
 */
export function Account({
  session,
  signOut,
  signOutEverywhere,
  waiting = {
    count: 0,
    online: false,
    sendNow: () => Promise.resolve(),
    discard: () => Promise.resolve(),
  },
}: {
  session: SessionView;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  waiting?: WaitingSessions;
}) {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  // The way out the person chose, held while they decide about the sessions still on the device.
  const [leaving, setLeaving] = useState<(() => Promise<void>) | null>(null);

  /** Ends the session, after asking about what is still waiting on this device. */
  async function leave(action: () => Promise<void>) {
    if (waiting.count > 0) {
      setLeaving(() => action);
      return;
    }
    await run(action);
  }

  async function run(action: () => Promise<void>) {
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    }
  }

  return (
    <section aria-labelledby="account-heading" className="space-y-8">
      <div>
        <h1 id="account-heading" className="text-2xl font-medium">
          Account
        </h1>
        <p className="mt-2 text-muted">Signed in as {session.name}</p>
      </div>
      <div>
        <h2 className="text-lg font-medium">Signed in on</h2>
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-raised">
          {session.devices.map((d) => (
            <li key={`${d.signedIn}-${d.device}`} className="px-4 py-3">
              <p className="font-medium">
                {d.device}
                {d.current ? " · This device" : ""}
              </p>
              <p className="text-sm text-muted">
                Signed in {formatTime(d.signedIn)} · Last used {formatTime(d.lastUsed)}
              </p>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <Button
          onPress={() => {
            void leave(signOut);
          }}
        >
          Sign out
        </Button>
        {asking ? (
          <div role="group" aria-label="Sign out everywhere" className="w-full space-y-3">
            <p>This signs out every device, this one too. Sign out everywhere?</p>
            <div className="flex gap-3">
              <Button
                variant="destructive"
                onPress={() => {
                  void leave(signOutEverywhere);
                }}
              >
                Yes, sign out everywhere
              </Button>
              <Button
                onPress={() => {
                  setAsking(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            onPress={() => {
              setAsking(true);
            }}
          >
            Sign out everywhere
          </Button>
        )}
        {leaving !== null && waiting.count > 0 && (
          <div role="group" aria-label="Sessions waiting to send" className="w-full space-y-3">
            <p>
              {formatCount(waiting.count, "session")} {waiting.count === 1 ? "is" : "are"} still
              waiting to send. Signing out deletes {waiting.count === 1 ? "it" : "them"} from this
              device.
            </p>
            <div className="flex flex-wrap gap-3">
              {waiting.online && (
                <Button
                  onPress={() => {
                    void waiting.sendNow();
                  }}
                >
                  Send now
                </Button>
              )}
              <Button
                variant="destructive"
                onPress={() => {
                  const action = leaving;
                  void run(async () => {
                    await waiting.discard();
                    await action();
                  });
                }}
              >
                Sign out and delete
              </Button>
              <Button
                onPress={() => {
                  setLeaving(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
        <div role="alert" className="w-full">
          {failed ? "Couldn’t sign out. Try again." : ""}
        </div>
      </div>
    </section>
  );
}
