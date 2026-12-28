import type { IconName } from "../components/icons";

/**
 * The app's sections, in the bottom bar's order (D10 G4): Home, Reading, Log in
 * the middle, Side content, Explore. Log is also the round button; the menu and the
 * top bar list the other four.
 */
export const sections = [
  { key: "home", label: "Home", to: "/", icon: "home" },
  // The Daily Log belongs to Reading (phase 27, Bobi's picks), and so do the Journey, the
  // Reading Queue (phase 43) and the Volumes (Home's day number and spines lead there, phase 29): they mark Reading as current.
  {
    key: "reading",
    label: "Reading",
    to: "/reading",
    icon: "reading",
    also: ["/daily-log", "/journey", "/stats", "/volumes", "/queue"],
  },
  { key: "log", label: "Log", to: "/log", icon: "log" },
  {
    key: "side-content",
    label: "Side content",
    to: "/side-content",
    icon: "side-content",
    also: ["/rankings"],
  },
  { key: "explore", label: "Explore", to: "/explore", icon: "explore" },
] as const satisfies readonly {
  key: string;
  label: string;
  to: string;
  icon: IconName;
  /** Other pages that belong to this section. */
  also?: readonly string[];
}[];

export type Section = (typeof sections)[number];

/** The four that the top bar and the menu list (Log is the round button). */
export const menuSections = sections.filter((s) => s.key !== "log");

/** How far along the bar's order an address is; anything else (Settings, Account…) comes after. */
export function sectionIndex(pathname: string): number {
  const under = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const found = sections.findIndex((s) =>
    s.to === "/"
      ? pathname === "/"
      : under(s.to) || ("also" in s && s.also.some((to) => under(to))),
  );
  return found === -1 ? sections.length : found;
}
