import type { ReactNode } from "react";
import { Button } from "./Button";

/**
 * An empty place (05 section 5): a dashed box with a headline naming the place,
 * one explaining line and one button. Example: "Your queue is empty" / "Add a
 * story to read next." / "Add to queue".
 */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <section className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-edge px-6 py-10 text-center">
      <h2 className="font-serif text-section font-medium">{title}</h2>
      <p className="max-w-prose text-body text-text-2">{children}</p>
      {action !== undefined && (
        <div className="mt-3">
          <Button variant="primary" onPress={action.onPress}>
            {action.label}
          </Button>
        </div>
      )}
    </section>
  );
}
