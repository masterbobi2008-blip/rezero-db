import type { MotionLevel } from "./prefs";
import { sectionIndex } from "./sections";

/** What the router tells us about a page change (a part of its `types` callback's argument). */
export interface PageChange {
  fromLocation?: { pathname: string };
  toLocation: { pathname: string };
  pathChanged: boolean;
}

/**
 * Which view transition a page change gets (D10 G3, phase 19), given the motion
 * level that applies. `false` means none at all.
 *  - Off: none, and none for a change that only moves the address's search part, nor between the
 *    rooms of Settings: there only the room moves (phase 68);
 *  - Reduced: a fade;
 *  - Full: the new page slides in from the side the section lies on in the bottom
 *    bar's order (forward or back); inside one section, a fade.
 * The classes they name are in `transitions.css`.
 */
export function pageTransitionTypes(change: PageChange, level: MotionLevel): string[] | false {
  if (level === "off" || !change.pathChanged || change.fromLocation === undefined) return false;
  const { pathname } = change.fromLocation;
  if (pathname.startsWith("/settings") && change.toLocation.pathname.startsWith("/settings"))
    return false;
  if (level === "reduced") return ["page-fade"];
  const from = sectionIndex(pathname);
  const to = sectionIndex(change.toLocation.pathname);
  if (from === to) return ["page-fade"];
  return [to > from ? "page-forward" : "page-back"];
}
