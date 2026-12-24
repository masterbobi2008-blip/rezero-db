import { useRouter } from "@tanstack/react-router";
import { EmptyState } from "../../components/EmptyState";

// Places the app leads to that arrive in later phases: adding an entry and editing a story
// (phase 36). "Back" goes back through the history, so the page you left is as you left it.

function Later({ title, children }: { title: string; children: string }) {
  const router = useRouter();
  return (
    <section aria-labelledby="standin-heading" className="space-y-6">
      <h1 id="standin-heading" className="font-serif text-title font-medium">
        {title}
      </h1>
      <EmptyState
        title={`${title} arrives in a later phase`}
        action={{
          label: "Back to Side content",
          onPress: () => {
            if (router.history.canGoBack()) router.history.back();
            else void router.navigate({ to: "/side-content" });
          },
        }}
      >
        {children}
      </EmptyState>
    </section>
  );
}

export const AddStandIn = () => (
  <Later title="Add entry">Adding a side story will happen here.</Later>
);
export const EditStandIn = () => (
  <Later title="Edit story">Changing a side story will happen here.</Later>
);
