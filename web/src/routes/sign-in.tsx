import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { signIn } from "../api/client";
import { sessionQuery } from "../api/queries";
import { safeNext } from "../auth/next";
import { flushHeldReports } from "../crash/report";
import { SignIn } from "../pages/SignIn";

export const Route = createFileRoute("/sign-in")({
  staticData: { title: "Sign in" },
  // `next`: the page to return to; `why=ended`: a session ended mid-page.
  validateSearch: (search: Record<string, unknown>): { next?: string; why?: "ended" } => ({
    ...(typeof search.next === "string" ? { next: search.next } : {}),
    ...(search.why === "ended" ? { why: "ended" as const } : {}),
  }),
  component: SignInRoute,
});

function SignInRoute() {
  const { next, why } = Route.useSearch();
  const client = useQueryClient();
  const router = useRouter();
  return (
    <SignIn
      ended={why === "ended"}
      submit={signIn}
      done={() => {
        void flushHeldReports(); // crash reports held while signed out
        void client.invalidateQueries({ queryKey: sessionQuery.queryKey });
        router.history.push(safeNext(next));
      }}
    />
  );
}
