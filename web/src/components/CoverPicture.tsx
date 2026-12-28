import type { ReactNode } from "react";
import { Picture } from "./Picture";

/**
 * A cover's small picture where a list has a place for one (phase 38). The server sends an
 * address only for a cover the rule allows; with none, or while the picture can't be loaded
 * (offline, a missing file), the place shows what it showed before.
 */
export function CoverPicture({ src, fallback }: { src: string | undefined; fallback: ReactNode }) {
  return <Picture className="size-full object-cover" src={src} lazy fallback={fallback} />;
}
