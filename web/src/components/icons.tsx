import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Circle,
  CircleCheck,
  ClipboardCheck,
  EllipsisVertical,
  File,
  ImageOff,
  ListChecks,
  ListOrdered,
  ListPlus,
  MapPin,
  Link2,
  Paperclip,
  Upload,
  ArrowUp,
  ArrowUpDown,
  ArrowUpToLine,
  BookOpen,
  Calculator,
  CalendarDays,
  ChartNoAxesColumn,
  List,
  Route,
  Settings2,
  Tent,
  FunnelX,
  Image,
  RectangleEllipsis,
  Rows2,
  Rows4,
  SlidersHorizontal,
  Users,
  ChevronLeft,
  ChevronRight,
  ChartColumn,
  Check,
  ChevronDown,
  CircleAlert,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  EyeOff,
  Flag,
  House,
  LayoutGrid,
  Info,
  Library,
  Menu,
  Minus,
  NotebookPen,
  Pencil,
  Plus,
  Repeat,
  RotateCcwClock,
  RotateCw,
  Ruler,
  Search,
  Settings,
  StickyNote,
  Table,
  Trash,
  TriangleAlert,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./cx";

// The app's icons (phase 18, Bobi's decision). Lucide (ISC) gives the general
// ones; the app's own symbols are drawn here. Both share one style: a 24 grid,
// one thin stroke, round caps and joins, `currentColor`, shown at 20 to 22 px.
// Pages never import Lucide: they use <Icon name=…>, so a swap is one file.

/** The one stroke width, on the 24 grid. */
const stroke = 1.5;

const fromLucide = {
  close: X,
  "chevron-down": ChevronDown,
  "chevron-up": ChevronUp,
  check: Check,
  alert: TriangleAlert,
  info: Info,
  plus: Plus,
  minus: Minus,
  search: Search,
  clock: Clock,
  eye: Eye,
  "eye-off": EyeOff,
  // Log reading (phase 24): the flag on "this reaches the last page", and the offline mark.
  flag: Flag,
  "wifi-off": WifiOff,
  // The app shell (phase 19): the four sections, Log, the menu and Settings.
  home: House,
  reading: BookOpen,
  "side-content": Library,
  explore: Compass,
  log: NotebookPen,
  menu: Menu,
  settings: Settings,
  // The Daily Log (phase 27): the table view and back, the bin, a session's marks, edit,
  // try again, "as of" and a row's chevron.
  table: Table,
  grid: LayoutGrid,
  bin: Trash,
  repeat: Repeat,
  ruler: Ruler,
  note: StickyNote,
  pencil: Pencil,
  refresh: RotateCw,
  history: RotateCcwClock,
  "chevron-right": ChevronRight,
  "chevron-left": ChevronLeft,
  // The Side content list (phase 31): filtering, sorting, the view toggle, a cover to come
  // and a story's characters.
  filters: SlidersHorizontal,
  sort: ArrowUpDown,
  "arrow-up": ArrowUp,
  "arrow-down": ArrowDown,
  // Next in the queue, and to its end (phase 43).
  "to-top": ArrowUpToLine,
  "to-end": ArrowDownToLine,
  "rows-comfortable": Rows2,
  "rows-compact": Rows4,
  "filter-off": FunnelX,
  picture: Image,
  people: Users,
  // Rankings (phase 41).
  rankings: ListOrdered,
  // The Story page (phase 33): the way back, confirming, the queue, chapters, places,
  // the cover and the files.
  "arrow-left": ArrowLeft,
  // The add and edit form (phase 36): a link to a field to fix.
  "arrow-right": ArrowRight,
  problem: CircleAlert,
  confirm: ClipboardCheck,
  queue: ListChecks,
  "queue-add": ListPlus,
  "part-finished": CircleCheck,
  "part-open": Circle,
  place: MapPin,
  "no-picture": ImageOff,
  upload: Upload,
  attach: Paperclip,
  link: Link2,
  file: File,
  more: EllipsisVertical,
  // Stats (phase 52).
  stats: ChartColumn,
  // The pages of Reading and Explore, in the menus (phase 52.1).
  calendar: CalendarDays,
  list: List,
  route: Route,
  bars: ChartNoAxesColumn,
  camp: Tent,
  sliders: Settings2,
  calculator: Calculator,
  // The chapter map editor (phase 47): every number in one field.
  field: RectangleEllipsis,
} as const satisfies Record<string, LucideIcon>;

/** What the app draws itself: its statuses, the "to confirm" mark and the spinner. */
const ownShapes = {
  // A circle with a tick, a half filled, nothing, a dash and a cross: five shapes
  // that differ without colour (status has no colour of its own, 05 section 5).
  "status-completed": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.8 2.8L16.2 9.6" />
    </>
  ),
  "status-reading": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" />
    </>
  ),
  "status-upcoming": <circle cx="12" cy="12" r="9" />,
  "status-bypassed": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h8" />
    </>
  ),
  "status-dropped": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9l6 6M15 9l-6 6" />
    </>
  ),
  "to-confirm": <circle cx="12" cy="12" r="9" strokeDasharray="3 3.2" />,
  // Three quarters of a ring: it turns, and where motion is off it stays as it is.
  spinner: <path d="M21 12a9 9 0 1 1-9-9" />,
} as const satisfies Record<string, ReactNode>;

export type IconName = keyof typeof fromLucide | keyof typeof ownShapes;

/** Every icon with where it comes from, for the showcase. */
export const iconList: readonly { name: IconName; source: "Lucide" | "Ours" }[] = [
  ...(Object.keys(fromLucide) as (keyof typeof fromLucide)[]).map((name) => ({
    name,
    source: "Lucide" as const,
  })),
  ...(Object.keys(ownShapes) as (keyof typeof ownShapes)[]).map((name) => ({
    name,
    source: "Ours" as const,
  })),
];

export interface IconProps {
  name: IconName;
  /** 20 to 22 px; 20 by default. 16 and 18 sit beside small text. */
  size?: 16 | 18 | 20 | 22;
  /**
   * Only for an icon that carries meaning on its own (a status, an icon-only
   * button): it gets this label. Without it the icon is hidden from screen readers.
   */
  label?: string;
  className?: string;
}

export function Icon({ name, size = 20, label, className }: IconProps) {
  const labelling =
    label === undefined
      ? ({ "aria-hidden": true } as const)
      : ({ role: "img", "aria-label": label } as const);
  if (name in fromLucide) {
    const Glyph = fromLucide[name as keyof typeof fromLucide];
    return <Glyph size={size} strokeWidth={stroke} className={className} {...labelling} />;
  }
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      className={cx(name === "spinner" && "motion-safe:animate-spin", className)}
      {...labelling}
    >
      {ownShapes[name as keyof typeof ownShapes]}
    </svg>
  );
}
