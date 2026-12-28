// The design tokens (phase 17, D10): the one place the app's colours, type and
// motion are written. Plain data, no logic. `npm run gen:tokens` turns it into
// `tokens.gen.css` (the CSS variables and Tailwind's names) and
// `report.gen.json` (every contrast and colour-blindness check, which the token
// page shows and the tests hold to AA). Never edit the two .gen files.
//
// Taken from concept 3, "spirit lights through the year" (phases 16 and 16.1).
// Bobi's hex values are never changed: the twelve dark palettes and the spirit
// colours below are exactly as picked; where one alone isn't enough, a pairing
// (an outline, an ink) is added next to it.

export const themeNames = ["dark", "light", "contrast", "mono"] as const;
export type ThemeName = (typeof themeNames)[number];

/** Dark and Light follow the scene; High contrast and Black and white don't. */
export const sceneThemes: readonly ThemeName[] = ["dark", "light"];

export interface Surfaces {
  /** The page. */
  ground: string;
  /** Panels, tracks, the front of the shelf. */
  raised: string;
  /** Decoration only (about 2:1): outlines of panels and bars, never the only sign of anything. */
  line: string;
}

export interface Scene {
  name: string;
  dark: Surfaces;
  /** The light partner: the same hue, a pale ground, a slightly deeper raised colour. */
  light: Surfaces;
}

/** Twelve scenes: four seasons, each with a morning, a day and an evening (the winter one a night). */
export const scenes: readonly Scene[] = [
  {
    name: "spring-morning",
    dark: { ground: "#2a1e2b", raised: "#36283a", line: "#5e4a63" },
    light: { ground: "#f4eaf5", raised: "#ebdaec", line: "#c4a9c6" },
  },
  {
    name: "spring-day",
    dark: { ground: "#0f2c2a", raised: "#153a37", line: "#2f6a63" },
    light: { ground: "#eaf5f4", raised: "#daeceb", line: "#a9c6c4" },
  },
  {
    name: "spring-evening",
    dark: { ground: "#2b2340", raised: "#362c50", line: "#5d4f86" },
    light: { ground: "#edeaf5", raised: "#dfdaec", line: "#b1a9c6" },
  },
  {
    name: "summer-morning",
    dark: { ground: "#1c2a36", raised: "#243645", line: "#46627a" },
    light: { ground: "#eaf0f5", raised: "#dae4ec", line: "#a9b9c6" },
  },
  {
    name: "summer-day",
    dark: { ground: "#0f2f22", raised: "#153d2c", line: "#2e6e4f" },
    light: { ground: "#eaf5f1", raised: "#daece5", line: "#a9c6ba" },
  },
  {
    name: "summer-evening",
    dark: { ground: "#1c1b3a", raised: "#25244a", line: "#4a477e" },
    light: { ground: "#ebeaf5", raised: "#dbdaec", line: "#aaa9c6" },
  },
  {
    name: "autumn-morning",
    dark: { ground: "#2b2018", raised: "#382a20", line: "#6a4c34" },
    light: { ground: "#f5efea", raised: "#ece2da", line: "#c6b5a9" },
  },
  {
    name: "autumn-day",
    dark: { ground: "#142a38", raised: "#1a3546", line: "#355f78" },
    light: { ground: "#eaf1f5", raised: "#dae5ec", line: "#a9bbc6" },
  },
  {
    name: "autumn-evening",
    dark: { ground: "#2a1528", raised: "#361c33", line: "#63385c" },
    light: { ground: "#f5eaf4", raised: "#ecdaea", line: "#c6a9c3" },
  },
  {
    name: "winter-morning",
    dark: { ground: "#1d2433", raised: "#262f42", line: "#4c5b78" },
    light: { ground: "#eaeef5", raised: "#dae0ec", line: "#a9b2c6" },
  },
  {
    name: "winter-day",
    dark: { ground: "#17262f", raised: "#1f313d", line: "#3f5e70" },
    light: { ground: "#eaf1f5", raised: "#dae5ec", line: "#a9bbc6" },
  },
  {
    name: "winter-night",
    dark: { ground: "#0b1228", raised: "#121b36", line: "#2e3f6e" },
    light: { ground: "#eaedf5", raised: "#dadeec", line: "#a9b0c6" },
  },
];

/** Until the clock exists (a later phase), the scene is summer evening, concept 3's default. */
export const defaultScene = "summer-evening";

/** A colour and the colour it is used against. */
export interface BandColour {
  fill: string;
  /** The text (the number) on the fill. */
  ink: string;
}

export interface Theme {
  /** `color-scheme`, so the browser's own controls match. */
  scheme: "dark" | "light";
  /**
   * The Side content list (phase 31, Bobi's picks): how much of the scene's ground backs a
   * control drawn over a painting, the soft shade behind the header's text, and the shadow of
   * the cover popover. Measured on all twelve painted scenes.
   */
  bandBacking: string;
  bandShade: string;
  popShadow: string;
  /** Fixed surfaces for the themes that ignore the scene (High contrast, Black and white). */
  fixed?: Surfaces;
  text: string;
  text2: string;
  muted: string;
  /** Outlines of buttons, fields and chips: 3:1 or more on every surface (WCAG 1.4.11). */
  edge: string;
  /** The action colour as a fill (Log reading, primary buttons), with its text. */
  action: string;
  onAction: string;
  /** The action colour as text or a link on the surfaces. */
  actionInk: string;
  /** What outlines the action fill where the fill alone is under 3:1 on the surface. */
  actionEdge: string;
  /**
   * The primary button's fill (phase 18): deep, never a bright colour, so a button
   * can't be mistaken for a score chip ("filled shapes are scores"). Its outline is
   * `actionEdge`; the fill itself is decoration against the surfaces.
   */
  actionDeep: string;
  /** The text on `actionDeep`. */
  onActionDeep: string;
  /** The primary button's glow: a colour with alpha, or `transparent` where there is none. */
  actionGlow: string;
  /** The width of the primary button's outline: thicker in High contrast. */
  actionEdgeWidth: string;
  /** Errors and destructive buttons (phase 18): the outline, 3:1 on the surfaces. */
  danger: string;
  /** Error text on the surfaces, 4.5:1 (7:1 in High contrast). */
  dangerInk: string;
  /** The keyboard focus ring: 3:1 or more on every surface. */
  focus: string;
  /** "Reading now" (ember): the fill, and its outline where the fill alone is under 3:1. */
  reading: string;
  readingEdge: string;
  wood: { top: string; body: string; dark: string };
  /** The seven spirit colours, sapphire to electric cyan, exactly as Bobi picked them. */
  spirits: readonly [string, string, string, string, string, string, string];
  /**
   * The Daily Log heatmap (phase 27, Bobi's picks): pages 1–9, 10–19, 20–34 and 35+ as
   * fills, and the pale core of the brightest light. Decoration: every cell has a label,
   * the table view lists every day, and rest days are hollow rings.
   */
  heat: { steps: readonly [string, string, string, string]; core: string };
  /**
   * The same four shades for side stories, in lilac (phase 49, Bobi's picks): Journey's days and
   * Stats' columns. A kind is always told by more than colour (a day of side stories is half as
   * tall), so High contrast and Black and white take the steps of `heat`.
   */
  heatSide: { steps: readonly [string, string, string, string] };
  /**
   * The two roles of a character (phase 54, Bobi's picks): a star for main, a dot for supporting.
   * Marks beside their word, never a filled shape with text; they differ in shape too.
   */
  role: { main: string; mainEdge: string; mainGlow: string; supporting: string };
  /**
   * The books of the Camps page (phase 58, Bobi's picks): a read one is filled and has a line, the
   * others are only an outline, dashed where the story is left out.
   */
  book: { fill: string; line: string; hollow: string };
  /** The seven score bands, 0–1.99 up to 9–10 (03): red, orange, yellow, green, teal, ocean, sapphire. */
  bands: readonly [
    BandColour,
    BandColour,
    BandColour,
    BandColour,
    BandColour,
    BandColour,
    BandColour,
  ];
  /** A chip's outline where the fills alone are under 3:1 on the surface; null when they pass alone. */
  bandOutline: string | null;
  /** CSS filter for photos and covers: Black and white turns them grey. */
  mediaFilter: string;
}

const spirits = [
  "#4f7cff",
  "#bfddf7",
  "#9aa8ff",
  "#b9a0f0",
  "#7cc8ff",
  "#4fe0e8",
  "#2ef2ff",
] as const;
const wood = { top: "#c08a56", body: "#8b5a33", dark: "#5f3b20" };

/**
 * The shelf's invented spines (phase 16.1; tokens since phase 29): a colour and a band colour
 * for each of six looks, so a volume's number picks its look. They are made up and tie to
 * nothing in the story; the real spines come with the real covers. The same in every theme:
 * a spine also carries its number and its mark, so colour is never alone.
 */
export const spines = [
  { base: "#2f5d62", band: "#e8d9a0" },
  { base: "#6b3a4a", band: "#f0c86a" },
  { base: "#7a5a34", band: "#f4e3b8" },
  { base: "#3c4f7a", band: "#cfe0ff" },
  { base: "#4c6b3a", band: "#e6f0b8" },
  { base: "#5b3f6e", band: "#f0d9ff" },
] as const;

// Bands for Dark and Light: the same seven fills with dark text, found by
// search and checked: every neighbouring pair is at least 10 apart (CIEDE2000)
// to normal vision and to protanopia, deuteranopia and tritanopia.
const colourBands = [
  { fill: "#e76258", ink: "#0b1620" },
  { fill: "#f69750", ink: "#0b1620" },
  { fill: "#f2db49", ink: "#0b1620" },
  { fill: "#7acb7c", ink: "#0b1620" },
  { fill: "#29e7d6", ink: "#0b1620" },
  { fill: "#57b5f2", ink: "#0b1620" },
  { fill: "#5c89f7", ink: "#0b1620" },
] as const;

export const themes: Record<ThemeName, Theme> = {
  dark: {
    scheme: "dark",
    text: "#eef2f7",
    text2: "#c9d3de",
    muted: "#97a6b5",
    edge: "#8a98ad",
    action: "#2ef2ff",
    onAction: "#06202a",
    actionInk: "#2ef2ff",
    actionEdge: "#2ef2ff",
    actionDeep: "#0f3440",
    onActionDeep: "#c8f7ff",
    actionGlow: "rgb(46 242 255 / 0.3)",
    actionEdgeWidth: "1.5px",
    danger: "#f27d86",
    dangerInk: "#f27d86",
    focus: "#f0c86a",
    reading: "#f0c86a",
    readingEdge: "#f0c86a",
    wood,
    spirits,
    bands: colourBands,
    heat: { steps: ["#1d5566", "#1d8c9e", "#22c3d3", "#2ef2ff"], core: "#f4feff" },
    heatSide: { steps: ["#574f86", "#7d6fb4", "#9f8bd8", "#b9a0f0"] },
    role: { main: "#ffdc5e", mainEdge: "#ffdc5e", mainGlow: "#ffd84d", supporting: "#a6eaa4" },
    book: { fill: "#4b65a8", line: "#7f9ad8", hollow: "#97a6b5" },
    bandOutline: null,
    bandBacking: "87%",
    bandShade: "rgb(6 5 18 / 0.7)",
    popShadow: "#050512",
    mediaFilter: "none",
  },
  light: {
    scheme: "light",
    text: "#16202b",
    text2: "#354454",
    muted: "#505d6a",
    edge: "#66727f",
    action: "#2ef2ff",
    onAction: "#06202a",
    actionInk: "#00606b",
    actionEdge: "#00606b",
    actionDeep: "#00606b",
    onActionDeep: "#f4fdff",
    actionGlow: "rgb(0 96 107 / 0.22)",
    actionEdgeWidth: "1.5px",
    danger: "#a3202c",
    dangerInk: "#a3202c",
    focus: "#16202b",
    reading: "#f0c86a",
    readingEdge: "#7a5a00",
    wood,
    spirits,
    bands: colourBands,
    heat: { steps: ["#9fdbe2", "#3fb6c4", "#0a8796", "#00606b"], core: "#0aa3b3" },
    heatSide: { steps: ["#cfc4ec", "#a896da", "#7f69bd", "#5b459c"] },
    role: {
      main: "#ffcf33",
      mainEdge: "#7a5a00",
      mainGlow: "rgb(255 207 51 / 0.45)",
      supporting: "#2e8b3a",
    },
    book: { fill: "#4b65a8", line: "#2f457f", hollow: "#66727f" },
    bandOutline: "#4a5662",
    bandBacking: "90%",
    bandShade: "rgb(255 255 255 / 0.74)",
    popShadow: "#050512",
    mediaFilter: "none",
  },
  contrast: {
    scheme: "dark",
    fixed: { ground: "#000000", raised: "#0d0d0d", line: "#8f8f8f" },
    text: "#ffffff",
    text2: "#f0f0f0",
    muted: "#d6d6d6",
    edge: "#cfcfcf",
    action: "#2ef2ff",
    onAction: "#06202a",
    actionInk: "#2ef2ff",
    actionEdge: "#2ef2ff",
    actionDeep: "#00262d",
    onActionDeep: "#ffffff",
    actionGlow: "transparent",
    actionEdgeWidth: "2px",
    danger: "#ff9aa1",
    dangerInk: "#ff9aa1",
    focus: "#f0c86a",
    reading: "#f0c86a",
    readingEdge: "#f0c86a",
    wood,
    spirits,
    bands: [
      { fill: "#fdb0a6", ink: "#000000" },
      { fill: "#f38a37", ink: "#000000" },
      { fill: "#f1da47", ink: "#000000" },
      { fill: "#a2f4a4", ink: "#000000" },
      { fill: "#2ac8b8", ink: "#000000" },
      { fill: "#b0dcfd", ink: "#000000" },
      { fill: "#81a7fe", ink: "#000000" },
    ],
    heat: { steps: ["#2f6f7d", "#45b3c4", "#86e8f2", "#d9fbff"], core: "#ffffff" },
    heatSide: { steps: ["#2f6f7d", "#45b3c4", "#86e8f2", "#d9fbff"] },
    role: { main: "#ffdc5e", mainEdge: "#ffdc5e", mainGlow: "transparent", supporting: "#a6eaa4" },
    book: { fill: "#4b65a8", line: "#ffffff", hollow: "#cfcfcf" },
    bandOutline: null,
    bandBacking: "96%",
    bandShade: "rgb(6 5 18 / 0.7)",
    popShadow: "#050512",
    mediaFilter: "none",
  },
  mono: {
    scheme: "dark",
    fixed: { ground: "#0b0b0b", raised: "#181818", line: "#5a5a5a" },
    text: "#f2f2f2",
    text2: "#d2d2d2",
    muted: "#b4b4b4",
    edge: "#9a9a9a",
    action: "#e8e8e8",
    onAction: "#0b0b0b",
    actionInk: "#e8e8e8",
    actionEdge: "#e8e8e8",
    actionDeep: "#2a2a2a",
    onActionDeep: "#f2f2f2",
    actionGlow: "transparent",
    actionEdgeWidth: "1.5px",
    // No colour at all: the alert icon and the words carry an error's meaning.
    danger: "#e6e6e6",
    dangerInk: "#f2f2f2",
    focus: "#ffffff",
    reading: "#d9d9d9",
    readingEdge: "#d9d9d9",
    wood: { top: "#a0a0a0", body: "#6e6e6e", dark: "#484848" },
    // Each spirit colour as the grey of the same brightness.
    spirits: ["#858585", "#d9d9d9", "#aeaeae", "#adadad", "#c0c0c0", "#cdcdcd", "#dcdcdc"],
    // Seven greys from dark (0–1.99) to light (9–10): white text on the first, black on the rest.
    bands: [
      { fill: "#646464", ink: "#ffffff" },
      { fill: "#777777", ink: "#000000" },
      { fill: "#8b8b8b", ink: "#000000" },
      { fill: "#a2a2a2", ink: "#000000" },
      { fill: "#bdbdbd", ink: "#000000" },
      { fill: "#dcdcdc", ink: "#000000" },
      { fill: "#ffffff", ink: "#000000" },
    ],
    heat: { steps: ["#4d4d4d", "#7d7d7d", "#b3b3b3", "#e6e6e6"], core: "#ffffff" },
    heatSide: { steps: ["#4d4d4d", "#7d7d7d", "#b3b3b3", "#e6e6e6"] },
    role: { main: "#f2f2f2", mainEdge: "#f2f2f2", mainGlow: "transparent", supporting: "#b4b4b4" },
    book: { fill: "#8a8a8a", line: "#f2f2f2", hollow: "#9a9a9a" },
    bandOutline: null,
    bandBacking: "96%",
    bandShade: "rgb(6 5 18 / 0.7)",
    popShadow: "#050512",
    mediaFilter: "grayscale(1)",
  },
};

/** The words for a band in tooltips and screen-reader labels: the range only, never a colour. */
export const bandRanges = [
  "0–1.99",
  "2–3.99",
  "4–4.99",
  "5–5.99",
  "6–7.99",
  "8–8.99",
  "9–10",
] as const;
export const bandColourNames = [
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "ocean",
  "sapphire",
] as const;

export interface TypeSize {
  /** rem on a phone (700 px or less) and on a laptop. */
  phone: string;
  laptop: string;
  line: string;
}

export const typeSizes = {
  display: { phone: "6rem", laptop: "9rem", line: "0.95" }, // the day number
  greeting: { phone: "1.5rem", laptop: "2rem", line: "1.2" },
  title: { phone: "1.625rem", laptop: "2.125rem", line: "1.15" },
  section: { phone: "1.25rem", laptop: "1.5rem", line: "1.25" },
  date: { phone: "1.125rem", laptop: "1.375rem", line: "1.3" },
  lead: { phone: "1rem", laptop: "1.25rem", line: "1.35" },
  body: { phone: "1rem", laptop: "1.0625rem", line: "1.45" },
  label: { phone: "0.8125rem", laptop: "0.875rem", line: "1.3" },
} as const satisfies Record<string, TypeSize>;

/** The laptop sizes start above this width, the phone's at or below it (spec 05). */
export const phoneMaxWidth = "700px";

export const fontFamilies = {
  serif: `"Alegreya", Georgia, "Times New Roman", serif`,
  sans: `"Alegreya Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`,
  display: `"Bodoni Moda", "Bodoni 72", Didot, Georgia, serif`,
} as const;

/** Milliseconds, from concept 3's real values. Reduce-motion makes every one 0. */
export const durations = {
  press: 160,
  hover: 200,
  leave: 420,
  enter: 650,
  reveal: 1500,
  stagger: 80,
} as const;

export const curves = {
  glide: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  spring: "cubic-bezier(0.2, 0.9, 0.3, 1.15)",
  loop: "ease-in-out",
} as const;
