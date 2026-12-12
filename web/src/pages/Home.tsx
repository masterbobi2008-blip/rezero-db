import { useQuery } from "@tanstack/react-query";
import { ApiProblem, type HomeView } from "../api/client";
import { homeQuery, versionQuery } from "../api/queries";
import { CrashPanel } from "../crash/CrashPanel";
import { useCrash } from "../crash/useCrash";
import { formatLongDate, formatWhole } from "../format/format";

// 03, "Greeting": gen 1's words, by Sofia time (the API decides which).
const greetings: Record<HomeView["greeting"], string> = {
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
        <HomeFailed error={home.error} retry={() => void home.refetch()} />
      ) : (
        <section aria-labelledby="home-heading">
          <p className="text-muted">{greetings[home.data.greeting]}</p>
          <h1 id="home-heading" className="mt-1 text-6xl font-bold tracking-tight">
            Day {formatWhole(home.data.journeyDay)}
          </h1>
          <p className="mt-2 text-lg">of your journey · {formatLongDate(home.data.today)}</p>
        </section>
      )}
      <AboutLine />
    </div>
  );
}

function HomeFailed({ error, retry }: { error: Error; retry: () => void }) {
  if (error instanceof ApiProblem && error.errorId !== undefined) {
    return <ApiCrash error={error} />;
  }
  return (
    <section role="alert">
      <p className="text-lg">Couldn’t reach the server.</p>
      <button
        type="button"
        onClick={retry}
        className="mt-4 min-h-11 rounded-md bg-accent px-5 font-medium text-on-accent"
      >
        Try again
      </button>
    </section>
  );
}

/** An API problem with its ID: the panel shows that ID, nothing is sent. */
function ApiCrash({ error }: { error: ApiProblem }) {
  return <CrashPanel crash={useCrash(error, "render", "/")} />;
}

function AboutLine() {
  const version = useQuery(versionQuery);
  return (
    <p className="text-sm text-muted">
      {version.data !== undefined ? `Version ${version.data} · ` : ""}
      <a href="/golden" className="underline underline-offset-4">
        Golden checks
      </a>
    </p>
  );
}
