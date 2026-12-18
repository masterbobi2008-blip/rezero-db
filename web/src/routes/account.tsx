import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { signOut, signOutEverywhere } from "../api/client";
import { sessionQuery } from "../api/queries";
import { requireSignIn } from "../auth/guard";
import { forgetEverything } from "../auth/watch";
import { Account } from "../pages/Account";
import { useOnline } from "../outbox/connection";
import { clearOutbox, sendWaiting, useOutbox } from "../outbox/queue";

export const Route = createFileRoute("/account")({
  beforeLoad: requireSignIn,
  staticData: { title: "Account" },
  component: AccountRoute,
});

function AccountRoute() {
  const session = useQuery({ ...sessionQuery, staleTime: 0 });
  const client = useQueryClient();
  const navigate = useNavigate();
  const outbox = useOutbox();
  const online = useOnline();

  // Both end with the sign-in page and an empty memory.
  async function leave(end: () => Promise<void>) {
    await end();
    await navigate({ to: "/sign-in" });
    await forgetEverything(client);
  }

  if (session.data === undefined || session.data === null) {
    return <p className="text-muted">Loading…</p>;
  }
  return (
    <Account
      session={session.data}
      signOut={() => leave(signOut)}
      signOutEverywhere={() => leave(signOutEverywhere)}
      waiting={{
        // Sessions the server hasn't taken, kept or refused: signing out deletes both kinds.
        count: outbox.filter((e) => e.status !== "sent").length,
        online,
        sendNow: async () => {
          await sendWaiting();
        },
        discard: clearOutbox,
      }}
    />
  );
}
