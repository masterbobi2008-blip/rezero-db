import { useRouter } from "@tanstack/react-router";
import { EmptyState } from "../../components/EmptyState";

// Places the list leads to that arrive in later phases (phase 31): a story's page (34) and
// adding an entry (36). "Back" goes back through the history, so the list is as you left it.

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

export const StoryStandIn = () => <Later title="Story">A story's own page will live here.</Later>;
export const AddStandIn = () => (
  <Later title="Add entry">Adding a side story will happen here.</Later>
);
