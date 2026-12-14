import type { ReactNode } from "react";
import { Icon } from "./icons";

/** The soft dashed "To confirm" tag (05 section 5): a thing not settled yet. Not a button. */
export function ToConfirmTag({ children = "To confirm" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-edge px-2 py-0.5 text-label text-text-2">
      <Icon name="to-confirm" size={16} />
      {children}
    </span>
  );
}
