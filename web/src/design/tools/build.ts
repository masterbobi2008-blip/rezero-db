// Builds the two generated files from tokens.ts (phase 17). Tooling only, and
// pure: it returns text, and `scripts/gen-tokens.ts` writes it to disk. The
// tests run it again and compare, so the committed files can't drift.
//
// The maths (contrast, colour-blindness, colour difference) lives here and in
// its two sibling modules, never in React: the token page only shows the report.

import {
  bandColourNames,
  bandRanges,
  curves,
  defaultScene,
  durations,
  fontFamilies,
  phoneMaxWidth,
  sceneThemes,
  scenes,
  spines,
  themeNames,
  themes,
  typeSizes,
  type Surfaces,
  type Theme,
  type ThemeName,
} from "../tokens.ts";
import { difference, simulate, visions, type Vision } from "./colour-blind.ts";
import { contrast, ratioText } from "./contrast.ts";

// ---------------------------------------------------------------- the rules

/** WCAG 2.2 AA; High contrast asks for AAA text (7:1). */
const textNeed = (theme: ThemeName) => (theme === "contrast" ? 7 : 4.5);
const nonTextNeed = 3;
/** How far apart neighbouring bands must look (CIEDE2000). Seven greys can't give as much. */
export const bandGapNeed = (theme: ThemeName) => (theme === "mono" ? 7 : 10);

// ---------------------------------------------------------------- the report

export interface Check {
  theme: ThemeName;
  /** The scene the surfaces came from; null for the themes that ignore the scene. */
  scene: string | null;
  group: string;
  name: string;
  fg: string;
  bg: string;
  /** The ratio as text, truncated (never rounded up): "4.5:1" always means at least 4.5. */
  shown: string;
  need: number;
  pass: boolean;
  /** False for decoration (outlines, the spirit colours): shown, never failing a test. */
  gated: boolean;
}

export interface BandGap {
  vision: Vision;
  /** Band index, 0 to 5: the gap between this band and the next. */
  from: number;
  shown: string;
  pass: boolean;
}

export interface BandReport {
  theme: ThemeName;
  need: number;
  names: readonly string[];
  ranges: readonly string[];
  fills: string[];
  inks: string[];
  /** The fills as each vision sees them. */
  simulated: Record<Vision, string[]>;
  gaps: BandGap[];
}

export interface Totals {
  gated: number;
  passed: number;
  failed: number;
  decoration: number;
}

export interface Report {
  totals: Totals;
  /** The same counts for each theme alone. */
  themeTotals: Record<ThemeName, Totals>;
  checks: Check[];
  bands: BandReport[];
}

/** A number as text, truncated to one decimal. */
function numberText(value: number): string {
  return new Intl.NumberFormat("en", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    roundingMode: "trunc",
  }).format(value);
}

/** The surfaces of one theme on one scene (or its fixed ones). */
function surfacesOf(theme: ThemeName, scene: string | null): Surfaces {
  const t = themes[theme];
  if (t.fixed !== undefined) return t.fixed;
  const found = scenes.find((s) => s.name === scene);
  if (found === undefined) throw new Error(`No scene ${String(scene)}`);
  return theme === "dark" ? found.dark : found.light;
}

function contexts(): { theme: ThemeName; scene: string | null }[] {
  const out: { theme: ThemeName; scene: string | null }[] = [];
  for (const theme of themeNames) {
    if (sceneThemes.includes(theme)) for (const s of scenes) out.push({ theme, scene: s.name });
    else out.push({ theme, scene: null });
  }
  return out;
}

function checksFor(theme: ThemeName, scene: string | null): Check[] {
  const t: Theme = themes[theme];
  const s = surfacesOf(theme, scene);
  const surfaces: [string, string][] = [
    ["ground", s.ground],
    ["raised", s.raised],
  ];
  const out: Check[] = [];
  const add = (
    group: string,
    name: string,
    fg: string,
    bg: string,
    need: number,
    gated: boolean,
  ) => {
    const ratio = contrast(fg, bg);
    out.push({
      theme,
      scene,
      group,
      name,
      fg,
      bg,
      shown: ratioText(ratio),
      need,
      pass: ratio >= need,
      gated,
    });
  };
  for (const [surfaceName, bg] of surfaces) {
    add("Text", `text on ${surfaceName}`, t.text, bg, textNeed(theme), true);
    add("Text", `text 2 on ${surfaceName}`, t.text2, bg, textNeed(theme), true);
    add("Text", `muted on ${surfaceName}`, t.muted, bg, textNeed(theme), true);
    add("Action", `action ink on ${surfaceName}`, t.actionInk, bg, textNeed(theme), true);
    add("Action", `action outline on ${surfaceName}`, t.actionEdge, bg, nonTextNeed, true);
    add("Outlines", `edge on ${surfaceName}`, t.edge, bg, nonTextNeed, true);
    add("Outlines", `focus ring on ${surfaceName}`, t.focus, bg, nonTextNeed, true);
    add("Outlines", `reading now outline on ${surfaceName}`, t.readingEdge, bg, nonTextNeed, true);
    add("Roles", `main's star outline on ${surfaceName}`, t.role.mainEdge, bg, nonTextNeed, true);
    add("Roles", `supporting's dot on ${surfaceName}`, t.role.supporting, bg, nonTextNeed, true);
    add("Books", `a read book's line on ${surfaceName}`, t.book.line, bg, nonTextNeed, true);
    add("Books", `another book's outline on ${surfaceName}`, t.book.hollow, bg, nonTextNeed, true);
    add("Danger", `danger text on ${surfaceName}`, t.dangerInk, bg, textNeed(theme), true);
    add("Danger", `danger outline on ${surfaceName}`, t.danger, bg, nonTextNeed, true);
    // The primary button's fill is deep on purpose; its outline (gated above) carries the 3:1.
    add(
      "Decoration",
      `primary button fill on ${surfaceName}`,
      t.actionDeep,
      bg,
      nonTextNeed,
      false,
    );
    // Decoration: shown so nobody mistakes it for something that carries meaning.
    add("Decoration", `line on ${surfaceName}`, s.line, bg, nonTextNeed, false);
  }
  add("Action", "action text on the action fill", t.onAction, t.action, textNeed(theme), true);
  add(
    "Action",
    "primary button text on its fill",
    t.onActionDeep,
    t.actionDeep,
    textNeed(theme),
    true,
  );
  t.bands.forEach((band, i) => {
    add(
      "Score bands",
      `band ${bandRanges[i] ?? ""} number on its fill`,
      band.ink,
      band.fill,
      textNeed(theme),
      true,
    );
  });
  if (t.bandOutline !== null) {
    for (const [surfaceName, bg] of surfaces) {
      add("Score bands", `chip outline on ${surfaceName}`, t.bandOutline, bg, nonTextNeed, true);
    }
  } else {
    t.bands.forEach((band, i) => {
      for (const [surfaceName, bg] of surfaces) {
        add(
          "Score bands",
          `band ${bandRanges[i] ?? ""} fill on ${surfaceName}`,
          band.fill,
          bg,
          nonTextNeed,
          true,
        );
      }
    });
  }
  t.spirits.forEach((colour, i) => {
    add("Decoration", `spirit ${String(i + 1)} on ground`, colour, s.ground, nonTextNeed, false);
  });
  t.heat.steps.forEach((colour, i) => {
    add(
      "Decoration",
      `heatmap shade ${String(i + 1)} on ground`,
      colour,
      s.ground,
      nonTextNeed,
      false,
    );
  });
  t.heatSide.steps.forEach((colour, i) => {
    add(
      "Decoration",
      `side-story shade ${String(i + 1)} on ground`,
      colour,
      s.ground,
      nonTextNeed,
      false,
    );
  });
  add(
    "Decoration",
    "wood (the shelf's top edge) on ground",
    t.wood.top,
    s.ground,
    nonTextNeed,
    false,
  );
  return out;
}

function bandReport(theme: ThemeName): BandReport {
  const t = themes[theme];
  const need = bandGapNeed(theme);
  const fills = t.bands.map((b) => b.fill);
  const gaps: BandGap[] = [];
  for (const vision of visions) {
    for (let i = 0; i < fills.length - 1; i++) {
      const d = difference(fills[i] ?? "", fills[i + 1] ?? "", vision);
      gaps.push({ vision, from: i, shown: numberText(d), pass: d >= need });
    }
  }
  return {
    theme,
    need,
    names: bandColourNames,
    ranges: bandRanges,
    fills,
    inks: t.bands.map((b) => b.ink),
    simulated: Object.fromEntries(
      visions.map((v) => [v, fills.map((f) => simulate(f, v))]),
    ) as Record<Vision, string[]>,
    gaps,
  };
}

export function buildReport(): Report {
  const checks = contexts().flatMap((c) => checksFor(c.theme, c.scene));
  const bands = themeNames.map(bandReport);
  const totalsOf = (theme?: ThemeName): Totals => {
    const mine = checks.filter((c) => theme === undefined || c.theme === theme);
    const gated = mine.filter((c) => c.gated);
    const gaps = bands
      .filter((b) => theme === undefined || b.theme === theme)
      .flatMap((b) => b.gaps);
    const passed = gated.filter((c) => c.pass).length + gaps.filter((g) => g.pass).length;
    const total = gated.length + gaps.length;
    return { gated: total, passed, failed: total - passed, decoration: mine.length - gated.length };
  };
  const themeTotals = Object.fromEntries(themeNames.map((t) => [t, totalsOf(t)])) as Record<
    ThemeName,
    Totals
  >;
  return { totals: totalsOf(), themeTotals, checks, bands };
}

// ------------------------------------------------------------------- the CSS

const header = `/* Generated by \`npm run gen:tokens\` from src/design/tokens.ts. Never edit by hand:
   the tests fail when this file is out of date.

   How the themes and scenes switch (D10 G2):
   - \`data-theme="dark|light|contrast|mono"\` picks a theme. With no data-theme the
     app is Dark, and Light when the device prefers light (Automatic).
   - \`data-scene="summer-evening"\` and the other eleven pick the scene whose ground,
     raised and line colours Dark and Light use (High contrast and Black and white
     ignore it). With no data-scene it is ${defaultScene}.
   - Put both on the same element (the page's root). A scene on a nested element
     also works, inside whichever theme is above it.
   - The writing, the spirit colours, cyan, ember and the wood never change with
     the scene. */
`;

const decl = (name: string, value: string) => `  ${name}: ${value};`;

/** The variables that depend on the theme but not on the scene. */
function themeVars(t: Theme): string[] {
  const v: [string, string][] = [
    ["--text", t.text],
    ["--text-2", t.text2],
    ["--muted", t.muted],
    ["--edge", t.edge],
    ["--action", t.action],
    ["--on-action", t.onAction],
    ["--action-ink", t.actionInk],
    ["--action-edge", t.actionEdge],
    ["--action-deep", t.actionDeep],
    ["--on-action-deep", t.onActionDeep],
    ["--action-glow", t.actionGlow],
    ["--action-edge-width", t.actionEdgeWidth],
    ["--danger", t.danger],
    ["--danger-ink", t.dangerInk],
    ["--focus", t.focus],
    ["--reading", t.reading],
    ["--reading-edge", t.readingEdge],
    ["--wood-top", t.wood.top],
    ["--wood", t.wood.body],
    ["--wood-dark", t.wood.dark],
    ["--band-outline", t.bandOutline ?? "transparent"],
    ["--media-filter", t.mediaFilter],
    ["--band-backing", t.bandBacking],
    ["--band-shade", t.bandShade],
    ["--pop-shadow", t.popShadow],
    ["--role-main", t.role.main],
    ["--role-main-edge", t.role.mainEdge],
    ["--role-main-glow", t.role.mainGlow],
    ["--role-supporting", t.role.supporting],
    ["--book-fill", t.book.fill],
    ["--book-line", t.book.line],
    ["--book-hollow", t.book.hollow],
  ];
  t.spirits.forEach((c, i) => v.push([`--spirit-${String(i + 1)}`, c]));
  t.heat.steps.forEach((c, i) => v.push([`--heat-${String(i + 1)}`, c]));
  v.push(["--heat-core", t.heat.core]);
  t.heatSide.steps.forEach((c, i) => v.push([`--heat-side-${String(i + 1)}`, c]));
  t.bands.forEach((b, i) => {
    v.push([`--band-${String(i + 1)}`, b.fill]);
    v.push([`--band-${String(i + 1)}-ink`, b.ink]);
  });
  return v.map(([n, val]) => decl(n, val)).concat(decl("color-scheme", t.scheme));
}

/** The three variables that take the scene's colours (or a fixed set). */
function surfaceVars(theme: ThemeName): string[] {
  const t = themes[theme];
  if (t.fixed !== undefined) {
    return [
      decl("--ground", t.fixed.ground),
      decl("--raised", t.fixed.raised),
      decl("--line", t.fixed.line),
    ];
  }
  return [
    decl("--ground", `var(--scene-${theme}-ground)`),
    decl("--raised", `var(--scene-${theme}-raised)`),
    decl("--line", `var(--scene-${theme}-line)`),
  ];
}

const block = (selectors: string[], lines: string[], indent = "") =>
  `${indent}${selectors.join(`,\n${indent}`)} {\n${lines.map((l) => indent + l).join("\n")}\n${indent}}\n`;

function sceneVars(scene: (typeof scenes)[number]): string[] {
  return (["dark", "light"] as const).flatMap((theme) => [
    decl(`--scene-${theme}-ground`, scene[theme].ground),
    decl(`--scene-${theme}-raised`, scene[theme].raised),
    decl(`--scene-${theme}-line`, scene[theme].line),
  ]);
}

export function buildCss(): string {
  const parts: string[] = [header];

  // Motion and type: the same in every theme.
  const durationLines = Object.entries(durations).map(([n, ms]) =>
    decl(`--dur-${n}`, `${String(ms)}ms`),
  );
  const phoneType = Object.entries(typeSizes).map(([n, s]) => decl(`--type-${n}`, s.phone));
  const laptopType = Object.entries(typeSizes).map(([n, s]) => decl(`--type-${n}`, s.laptop));
  parts.push("\n/* Motion and type */\n");
  parts.push(block([":root"], [...durationLines, ...phoneType]));
  parts.push(
    `@media (min-width: ${String(Number.parseInt(phoneMaxWidth, 10) + 1)}px) {\n${block([":root"], laptopType, "  ")}}\n`,
  );
  parts.push(
    `/* The device's reduce-motion always wins: every duration becomes 0. */\n@media (prefers-reduced-motion: reduce) {\n${block(
      [":root"],
      Object.keys(durations).map((n) => decl(`--dur-${n}`, "0ms")),
      "  ",
    )}}\n`,
  );
  // The motion switch (phase 19, D10 G3): `data-motion` on the root. The shell sets
  // "off" when the device's reduce-motion is on, so the media block above is only
  // the safety net for the moment before the script runs.
  parts.push(
    `/* The motion switch: Off stops every duration; Reduced keeps the quick fades and drops the long reveals. */\n${block(
      [`:root[data-motion="off"]`],
      Object.keys(durations).map((n) => decl(`--dur-${n}`, "0ms")),
    )}${block([`:root[data-motion="reduced"]`], [decl("--dur-reveal", "0ms"), decl("--dur-stagger", "0ms")])}`,
  );

  // The shelf's invented spines: the same in every theme.
  parts.push("\n/* The shelf's invented spines */\n");
  parts.push(
    block(
      [":root"],
      spines.flatMap((spine, i) => [
        decl(`--spine-${String(i + 1)}`, spine.base),
        decl(`--spine-${String(i + 1)}-band`, spine.band),
      ]),
    ),
  );

  // The scenes' raw colours. :root first, so a data-scene on the root wins by being later.
  parts.push(
    "\n/* The twelve scenes: each one's ground, raised and line, for Dark and for Light */\n",
  );
  const fallback = scenes.find((s) => s.name === defaultScene);
  if (fallback === undefined) throw new Error("defaultScene is not a scene");
  parts.push(block([":root"], sceneVars(fallback)));
  for (const scene of scenes) parts.push(block([`[data-scene="${scene.name}"]`], sceneVars(scene)));

  // The themes. Order matters: equal specificity, so the later one wins.
  parts.push("\n/* The themes */\n");
  for (const theme of themeNames) {
    const t = themes[theme];
    const full = theme === "dark" ? [":root", `[data-theme="dark"]`] : [`[data-theme="${theme}"]`];
    parts.push(block(full, [...surfaceVars(theme), ...themeVars(t)]));
    if (sceneThemes.includes(theme)) {
      // A scene on a nested element re-reads its own colours inside the theme above it.
      const nested =
        theme === "dark"
          ? [`:root [data-scene]`, `[data-theme="dark"] [data-scene]`]
          : [`[data-theme="${theme}"] [data-scene]`];
      parts.push(block(nested, surfaceVars(theme)));
    }
  }

  // Automatic: with no data-theme, a device that prefers light gets Light.
  const light = themes.light;
  parts.push("\n/* Automatic: no data-theme, and the device prefers light */\n");
  parts.push(
    `@media (prefers-color-scheme: light) {\n${block([":root:not([data-theme])"], [...surfaceVars("light"), ...themeVars(light)], "  ")}${block(
      [`:root:not([data-theme]) [data-scene]:not([data-theme])`],
      surfaceVars("light"),
      "  ",
    )}}\n`,
  );

  // What Tailwind may use. `inline` makes its classes read the live variable,
  // so a theme switch changes every class at once.
  const colourNames: [string, string][] = [
    ["ground", "ground"],
    ["raised", "raised"],
    ["line", "line"],
    ["text", "text"],
    ["text-2", "text-2"],
    ["muted", "muted"],
    ["edge", "edge"],
    ["action", "action"],
    ["on-action", "on-action"],
    ["action-ink", "action-ink"],
    ["action-edge", "action-edge"],
    ["action-deep", "action-deep"],
    ["on-action-deep", "on-action-deep"],
    ["danger", "danger"],
    ["danger-ink", "danger-ink"],
    ["focus", "focus"],
    ["reading", "reading"],
    ["reading-edge", "reading-edge"],
    ["band-outline", "band-outline"],
    ["wood-top", "wood-top"],
    ["wood", "wood"],
    ["wood-dark", "wood-dark"],
  ];
  for (let i = 1; i <= 4; i++) colourNames.push([`heat-${String(i)}`, `heat-${String(i)}`]);
  colourNames.push(["heat-core", "heat-core"]);
  for (let i = 1; i <= 4; i++)
    colourNames.push([`heat-side-${String(i)}`, `heat-side-${String(i)}`]);
  for (let i = 1; i <= 7; i++) {
    colourNames.push([`spirit-${String(i)}`, `spirit-${String(i)}`]);
    colourNames.push([`band-${String(i)}`, `band-${String(i)}`]);
    colourNames.push([`band-${String(i)}-ink`, `band-${String(i)}-ink`]);
  }
  const themeLines = [
    decl("--color-*", "initial"),
    decl("--color-transparent", "transparent"),
    ...colourNames.map(([tw, v]) => decl(`--color-${tw}`, `var(--${v})`)),
    // The primary button's glow (a layer behind it; only its opacity moves).
    decl("--shadow-glow", "0 0 14px 2px var(--action-glow)"),
    ...Object.keys(typeSizes).flatMap((n) => [
      decl(`--text-${n}`, `var(--type-${n})`),
      decl(`--text-${n}--line-height`, typeSizes[n as keyof typeof typeSizes].line),
    ]),
  ];
  parts.push("\n/* Tailwind (D11 F4): the names the classes use */\n");
  parts.push(`@theme inline {\n${themeLines.join("\n")}\n}\n\n`);
  parts.push(
    `@theme {\n${[
      decl("--font-serif", fontFamilies.serif),
      decl("--font-sans", fontFamilies.sans),
      decl("--font-display", fontFamilies.display),
      decl("--ease-glide", curves.glide),
      decl("--ease-spring", curves.spring),
      decl("--ease-loop", curves.loop),
    ].join("\n")}\n}\n`,
  );
  return parts.join("");
}

/** The report as the text kept in `report.gen.json`: one check per line, so a change reads as a diff. */
export function serializeReport(report: Report): string {
  const lines = report.checks.map((c) => JSON.stringify(c));
  return `{\n"totals": ${JSON.stringify(report.totals)},\n"themeTotals": ${JSON.stringify(report.themeTotals)},\n"checks": [\n${lines.join(",\n")}\n],\n"bands": ${JSON.stringify(report.bands)}\n}\n`;
}
