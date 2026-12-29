import { lazy, Suspense, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import type { InfoIcon } from "./InfoIcon";

type Props = ComponentProps<typeof InfoIcon>;

// Without a connection the icon stays away; the number itself is there.
const Icon = lazy(() =>
  import("./InfoIcon").then(
    (m) => ({ default: m.InfoIcon }),
    (): { default: (props: Props) => ReactNode } => ({ default: () => null }),
  ),
);

/** The info icon for Home: fetched only once the page is there and the browser has nothing to do. */
export function InfoIconLater(props: Props) {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    const show = () => {
      setQuiet(true);
    };
    // Safari has no idle callback: a moment later is as good.
    if (typeof window.requestIdleCallback !== "function") {
      const id = window.setTimeout(show, 500);
      return () => {
        window.clearTimeout(id);
      };
    }
    const id = window.requestIdleCallback(show);
    return () => {
      window.cancelIdleCallback(id);
    };
  }, []);
  return (
    quiet && (
      <Suspense>
        <Icon {...props} />
      </Suspense>
    )
  );
}
