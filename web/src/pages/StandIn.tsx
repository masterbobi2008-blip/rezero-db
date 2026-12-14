import { useNavigate } from "@tanstack/react-router";
import { EmptyState } from "../components/EmptyState";

/**
 * A place in the app's menu whose page isn't built yet (phase 19, pick 2a): a calm
 * empty state with a way home. Later phases replace it with the real page.
 */
export function StandIn({ title, children }: { title: string; children: string }) {
  const navigate = useNavigate();
  return (
    <section aria-labelledby="standin-heading" className="space-y-6">
      <h1 id="standin-heading" className="font-serif text-title font-medium">
        {title}
      </h1>
      <EmptyState
        title={`${title} arrives in a later phase`}
        action={{ label: "Go to Home", onPress: () => void navigate({ to: "/" }) }}
      >
        {children}
      </EmptyState>
    </section>
  );
}
