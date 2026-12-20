import type { ReactNode } from "react";
import { Button } from "./Button";
import { Icon, type IconName } from "./icons";

/**
 * A place that failed (05 section 5): what happened, then what to do, with no
 * technical words. An alert icon, the danger outline and the words carry it, so
 * colour is never alone. A screen reader hears it at once.
 */
export function ErrorState({
  title,
  children,
  action,
}: {
  title: string;
  /** What to do next. */
  children: ReactNode;
  action?: { label: string; onPress: () => void; icon?: IconName };
}) {
  return (
    <section
      role="alert"
      className="flex flex-col items-start gap-2 rounded-2xl border border-danger px-6 py-5"
    >
      <h2 className="flex items-center gap-2 font-serif text-section font-medium text-danger-ink">
        <Icon name="alert" size={22} />
        {title}
      </h2>
      <p className="max-w-prose text-body text-text-2">{children}</p>
      {action !== undefined && (
        <div className="mt-2">
          <Button variant="secondary" onPress={action.onPress}>
            {action.icon !== undefined && <Icon name={action.icon} size={20} />}
            {action.label}
          </Button>
        </div>
      )}
    </section>
  );
}
