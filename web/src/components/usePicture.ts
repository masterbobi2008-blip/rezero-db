import { useEffect, useRef, useState } from "react";
import { onReturn } from "../outbox/connection";

/**
 * The pauses, in milliseconds, before a picture that failed is asked for again (phase 45.1). The
 * media service has already tried the file store a few times by itself, so these are longer.
 */
export const pauses = [2_000, 6_000, 18_000] as const;

/**
 * The last answer each picture got. An `<img>` says only that it failed, not why; the browser's
 * own list of requests knows the status. A 404 (a cover the rule hides answers one too) or any
 * other refusal is final. 0, or nothing at all, is a lost connection.
 */
const answers = new Map<string, number>();
if (
  typeof PerformanceObserver !== "undefined" &&
  PerformanceObserver.supportedEntryTypes.includes("resource")
) {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
      const { pathname } = new URL(entry.name);
      if (pathname.startsWith("/api/v1/media/files/")) notePictureAnswer(pathname, entry);
    }
  }).observe({ type: "resource", buffered: true });
}

export function notePictureAnswer(src: string, answer: { responseStatus: number }): void {
  answers.set(src, answer.responseStatus);
}

function refused(src: string): boolean {
  const status = answers.get(new URL(src, location.href).pathname) ?? 0;
  return status >= 400 && status < 500;
}

/**
 * One picture that finds its own way back. While `failed` the page shows its stand-in; the
 * picture is asked for again out of sight, and comes back only once it has loaded whole, so
 * nothing flickers. After the last pause it stays away until the connection or the tab returns.
 * `missing` is a failure the server meant: the file isn't there, and nothing is tried again.
 */
export function usePicture(src: string | undefined): {
  failed: boolean;
  missing: boolean;
  onError: () => void;
} {
  // The address that failed, so a new one gets its own start.
  const [broken, setBroken] = useState<string>();
  const [final, setFinal] = useState<string>();
  // Kept until the page shows it, so the browser doesn't ask for it once more.
  const loaded = useRef<HTMLImageElement>(undefined);
  const failed = src !== undefined && broken === src;

  useEffect(() => {
    if (!failed) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let asking: HTMLImageElement | undefined;
    const wait = () => {
      const pause = pauses[tries];
      if (pause === undefined) return;
      tries += 1;
      timer = setTimeout(ask, pause);
    };
    const ask = () => {
      if (refused(src)) {
        setFinal(src);
        return;
      }
      // Without a connection a try is wasted: `onReturn` asks when it is back.
      if (!navigator.onLine) return;
      const image = new Image();
      asking = image;
      image.onload = () => {
        loaded.current = image;
        setBroken(undefined);
        setFinal(undefined);
      };
      image.onerror = () => {
        asking = undefined;
        wait();
      };
      image.src = src;
    };
    wait();
    const stop = onReturn(() => {
      if (asking !== undefined) return; // already on its way
      clearTimeout(timer);
      tries = 0;
      ask();
    });
    return () => {
      stop();
      clearTimeout(timer);
      if (asking !== undefined) asking.onload = asking.onerror = null;
    };
  }, [failed, src]);

  return {
    failed,
    missing: failed && final === src,
    onError: () => {
      setBroken(src);
    },
  };
}
