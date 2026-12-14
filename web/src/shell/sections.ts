import type { IconName } from "../components/icons";

/**
 * The app's sections, in the bottom bar's order (D10 G4): Home, Reading, Log in
 * the middle, Side content, Explore. Log is also the round button; the menu and the
 * top bar list the other four.
 */
export const sections = [
  { key: "home", label: "Home", to: "/", icon: "home" },
  { key: "reading", label: "Reading", to: "/reading", icon: "reading" },
  { key: "log", label: "Log", to: "/log", icon: "log" },
  { key: "side-content", label: "Side content", to: "/side-content", icon: "side-content" },
  { key: "explore", label: "Explore", to: "/explore", icon: "explore" },
] as const satisfies readonly {
  key: string;
  label: string;
  to: string;
  icon: IconName;
}[];

export type Section = (typeof sections)[number];

/** The four that the top bar and the menu list (Log is the round button). */
export const menuSections = sections.filter((s) => s.key !== "log");

/** How far along the bar's order an address is; anything else (Settings, Account…) comes after. */
export function sectionIndex(pathname: string): number {
  const found = sections.findIndex((s) =>
    s.to === "/" ? pathname === "/" : pathname === s.to || pathname.startsWith(`${s.to}/`),
  );
  return found === -1 ? sections.length : found;
}
