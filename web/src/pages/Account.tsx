import { useState } from "react";
import type { SessionView } from "../api/client";
import { Button } from "../components/Button";
import { formatTime } from "../format/format";

/**
 * The account page (phase 12): who is signed in, on which devices, and the
 * two ways out. "Sign out everywhere" asks first and ends this device too.
 */
export function Account({
  session,
  signOut,
  signOutEverywhere,
}: {
  session: SessionView;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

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
            void run(signOut);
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
                  void run(signOutEverywhere);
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
        <div role="alert" className="w-full">
          {failed ? "Couldn’t sign out. Try again." : ""}
        </div>
      </div>
    </section>
  );
}
