import type { IconName } from "../components/icons";

/**
 * The app's sections, in the bottom bar's order (D10 G4): Home, Reading, Log in
 * the middle, Side content, Explore. Log is also the round button; the menu and the
 * top bar list the other four.
 *
 * Reading, Side content (since phase 78) and Explore are doors, not places (phase 52.1, F7): each
 * opens a menu of its `pages`, and every one of those pages has tabs to its sisters. **This is the one list**: the
 * menu, the tabs, the current section and the order of page changes all read it. A page that
 * isn't built yet has no address: the menu says "Comes later" and the tabs leave it out. Its
 * build phase gives it `to`.
 */
export const sections = [
  { key: "home", label: "Home", to: "/", icon: "home" },
  {
    key: "reading",
    label: "Reading",
    // An old address: it leads on to the first page of the section.
    to: "/reading",
    icon: "reading",
    pages: [
      { key: "daily-log", label: "Daily Log", to: "/daily-log", icon: "calendar" },
      { key: "volumes", label: "Volumes", to: "/volumes", icon: "reading" },
      { key: "queue", label: "Reading Queue", short: "Queue", to: "/queue", icon: "list" },
      { key: "journey", label: "Journey", to: "/journey", icon: "route" },
      { key: "stats", label: "Stats", to: "/stats", icon: "bars" },
    ],
  },
  { key: "log", label: "Log", to: "/log", icon: "log" },
  {
    key: "side-content",
    label: "Side content",
    // Its first page too (phase 78, Part 3).
    to: "/side-content",
    icon: "side-content",
    pages: [
      { key: "stories", label: "Stories", to: "/side-content", icon: "side-content" },
      { key: "rankings", label: "Rankings", to: "/rankings", icon: "rankings" },
    ],
  },
  {
    key: "explore",
    label: "Explore",
    to: "/explore",
    icon: "explore",
    pages: [
      { key: "characters", label: "Characters", to: "/characters", icon: "people" },
      { key: "locations", label: "Locations", to: "/locations", icon: "place" },
      { key: "camps", label: "Camps", to: "/camps", icon: "camp" },
      { key: "rubric", label: "Rubric", to: "/rubric", icon: "sliders" },
      {
        key: "calculated",
        label: "How it’s calculated",
        short: "Maths",
        to: "/guide",
        icon: "calculator",
      },
    ],
  },
] as const satisfies readonly {
  key: string;
  label: string;
  to: string;
  icon: IconName;
  /** The section's own pages, in the menu's and the tabs' order. */
  pages?: readonly {
    key: string;
    label: string;
    /** What its tab says on a phone, where the whole name doesn't fit. */
    short?: string;
    icon: IconName;
    /** Its address, once it is built. */
    to?: string;
  }[];
}[];

export type Section = (typeof sections)[number];

/** A section with a menu: Reading, Side content or Explore. */
export type Door = Extract<Section, { pages: unknown }>;

/** A page that is built: it has an address. */
export type BuiltPage = Extract<Door["pages"][number], { to: string }>;

/** One page of a section, as the menu and the tabs read it; one without an address comes later. */
export type SectionPage = BuiltPage | { key: string; label: string; icon: IconName };

export const isBuilt = (page: SectionPage): page is BuiltPage => "to" in page;

export const isDoor = (section: Section): section is Door => "pages" in section;

/** The section of this name that has a menu. */
export function door(key: Door["key"]): Door {
  const found = sections.find((s): s is Door => s.key === key);
  if (found === undefined) throw new Error("no such section");
  return found;
}

/** The four that the top bar and the menu list (Log is the round button). */
export const menuSections = sections.filter((s) => s.key !== "log");

const under = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`);

/** How far along the bar's order an address is; anything else (Settings, Account…) comes after. */
export function sectionIndex(pathname: string): number {
  const found = sections.findIndex((s) => {
    if (s.to === "/") return pathname === "/";
    if (under(pathname, s.to)) return true;
    const others: readonly string[] =
      "pages" in s ? (s.pages as readonly SectionPage[]).filter(isBuilt).map((p) => p.to) : [];
    return others.some((to) => under(pathname, to));
  });
  return found === -1 ? sections.length : found;
}
