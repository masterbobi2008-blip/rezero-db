import { useQuery } from "@tanstack/react-query";
import type { HomeView } from "../api/client";
import { homeQuery, versionQuery } from "../api/queries";
import { formatLongDate, formatWhole } from "../format/format";
import { AsOf } from "../outbox/AsOf";
import { WaitingChip } from "../outbox/WaitingChip";
import { LoadFailed } from "./LoadFailed";

// 03, "Greeting": gen 1's words, by Sofia time (the API decides which).
export const greetings: Record<HomeView["greeting"], string> = {
  morning: "Good morning, Bobi",
  afternoon: "Good afternoon, Bobi",
  evening: "Good evening, Bobi",
  late: "Up late, Bobi?",
};

/** Home, for now (phase 11): today's journey day. Signed in only (phase 12). */
export function Home() {
  const home = useQuery(homeQuery);
  return (
    <div className="space-y-8">
      {home.isPending ? (
        <p className="text-muted">Loading…</p>
      ) : home.isError ? (
        <LoadFailed error={home.error} retry={() => void home.refetch()} route="/" />
      ) : (
        <section aria-labelledby="home-heading">
          <p className="text-muted">{greetings[home.data.greeting]}</p>
          <h1 id="home-heading" className="mt-1 text-6xl font-medium tracking-tight">
            Day {formatWhole(home.data.journeyDay)}
          </h1>
          <p className="mt-2 text-lg">of your journey · {formatLongDate(home.data.today)}</p>
          <AsOf queryKey={homeQuery.queryKey} />
        </section>
      )}
      <WaitingChip />
      <AboutLine />
    </div>
  );
}

function AboutLine() {
  const version = useQuery(versionQuery);
  return (
    <p className="text-sm text-muted">
      {version.data !== undefined ? `Version ${version.data} · ` : ""}
      <a href="/whats-new" className="underline underline-offset-4">
        What’s new
      </a>
      {" · "}
      <a href="/golden" className="underline underline-offset-4">
        Golden checks
      </a>
      {" · "}
      <a href="/concept/3" className="underline underline-offset-4">
        Design concept 3
      </a>
      {" · "}
      <a href="/dev/tokens" className="underline underline-offset-4">
        Design tokens
      </a>
      {" · "}
      <a href="/dev/components" className="underline underline-offset-4">
        Components
      </a>
    </p>
  );
}
