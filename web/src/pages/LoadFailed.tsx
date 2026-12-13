import { ApiProblem } from "../api/client";
import { CrashPanel } from "../crash/CrashPanel";
import { useCrash } from "../crash/useCrash";

/**
 * What a page shows when its data didn't load (phase 13, from Home's): an
 * API problem with its ID shows that ID (it is already in the log, nothing
 * is sent); anything else is "couldn't reach the server" with a retry.
 * `route` is the page's route pattern, never its address.
 */
export function LoadFailed({
  error,
  retry,
  route,
}: {
  error: Error;
  retry: () => void;
  route: string;
}) {
  if (error instanceof ApiProblem && error.errorId !== undefined) {
    return <ApiCrash error={error} route={route} />;
  }
  return (
    <section role="alert">
      <p className="text-lg">Couldn’t reach the server.</p>
      <button
        type="button"
        onClick={retry}
        className="mt-4 min-h-11 rounded-md bg-action border border-action-edge px-5 font-medium text-on-action"
      >
        Try again
      </button>
    </section>
  );
}

/** An API problem with its ID: the panel shows that ID, nothing is sent. */
function ApiCrash({ error, route }: { error: ApiProblem; route: string }) {
  return <CrashPanel crash={useCrash(error, "render", route)} />;
}
