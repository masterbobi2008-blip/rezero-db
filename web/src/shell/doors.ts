import { lazy, useCallback, useEffect, useState } from "react";
import type { Door } from "./sections";

const load = () => import("./SectionMenu");

/** The menu itself, in its own file: the first paint never waits for it. */
export const SectionMenu = lazy(load);

/**
 * Which section's menu is open. The menu's file is fetched as soon as the browser has a quiet
 * moment, so the first press finds it there.
 */
export function useSectionMenu() {
  const [open, setOpen] = useState<Door["key"] | null>(null);
  useEffect(() => {
    // Safari has no idle callback: a moment later is as good.
    const idle = typeof window.requestIdleCallback === "function";
    const fetchIt = () => {
      // Without a connection it is asked for again at the press.
      load().catch(() => undefined);
    };
    const id = idle ? window.requestIdleCallback(fetchIt) : window.setTimeout(fetchIt, 500);
    return () => {
      if (idle) window.cancelIdleCallback(id);
      else window.clearTimeout(id);
    };
  }, []);
  const close = useCallback(() => {
    setOpen(null);
  }, []);
  return {
    open,
    close,
    toggle: (key: Door["key"]) => {
      setOpen((was) => (was === key ? null : key));
    },
  };
}
