import type { ReactNode } from "react";
import { cx } from "./cx";
import type { Density } from "./ListRow";

// Loading states (FBK-5, 05 section 5): grey blocks shaped like what is coming,
// never a bare spinner. The blocks only pulse in opacity, and stay still where
// the device asks for no motion.

/** One grey block. Give it the size and shape of the thing it stands for. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("block rounded-md bg-line motion-safe:animate-pulse", className)}
    />
  );
}

/**
 * Wraps skeletons so a screen reader hears "Loading…" once, politely, and not a
 * pile of empty blocks. Swap it for the real content when the data arrives.
 */
export function Loading({ label = "Loading…", children }: { label?: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** A list's rows as blocks: a status circle, a name, some details and a chip. */
export function SkeletonRows({
  count = 4,
  density = "comfortable",
}: {
  count?: number;
  density?: Density;
}) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-1.5">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className={cx(
            "flex items-center gap-3 rounded-xl border border-line bg-raised px-4",
            density === "comfortable" ? "min-h-14 py-2" : "min-h-11 py-1",
          )}
        >
          <Skeleton className="size-5.5 shrink-0 rounded-full" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-4 flex-1 max-[700px]:hidden" />
          <Skeleton className="ml-auto h-8 w-14 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** A panel's worth of text lines. */
export function SkeletonText({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cx("h-4", i === lines - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}
