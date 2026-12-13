import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { formatDecimal, formatWhole } from "../format/format";
import reportJson from "./report.gen.json";
import {
  sceneLabel,
  themeChoices,
  themeLabels,
  type ThemeChoice,
  type TokensSearch,
} from "./search";
import type { Report } from "./tools/build.ts";
import {
  bandColourNames,
  bandRanges,
  curves,
  durations,
  fontFamilies,
  sceneThemes,
  scenes,
  themes,
  typeSizes,
  type ThemeName,
} from "./tokens";

// /dev/tokens (phase 17): the design tokens as the app uses them, and the
// report of every contrast and colour-blindness check. A developer page, in no
// menu. It does no maths: the report is made by `npm run gen:tokens`
// (src/design/tools) and the tests hold it to AA; this page only shows it.
const report = reportJson as unknown as Report;

const scoreSamples = ["1.20", "3.00", "4.50", "5.50", "7.00", "8.50", "9.50"] as const;
const visionNames = {
  normal: "Normal vision",
  protanopia: "Protanopia (no red cones)",
  deuteranopia: "Deuteranopia (no green cones)",
  tritanopia: "Tritanopia (no blue cones)",
} as const;

/** True when the device prefers a light colour scheme (what Automatic follows). */
function useDevicePrefersLight(): boolean {
  const query = "(prefers-color-scheme: light)";
  const list = () =>
    typeof window.matchMedia === "function" ? window.matchMedia(query) : undefined;
  return useSyncExternalStore(
    (notify) => {
      const l = list();
      l?.addEventListener("change", notify);
      return () => l?.removeEventListener("change", notify);
    },
    () => list()?.matches ?? false,
    () => false,
  );
}

/** Puts the chosen theme and scene on the page's root, as Settings will later. */
function useRootAttributes(theme: ThemeChoice, scene: string) {
  useEffect(() => {
    const root = document.documentElement;
    const before = {
      theme: root.getAttribute("data-theme"),
      scene: root.getAttribute("data-scene"),
    };
    if (theme === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    root.setAttribute("data-scene", scene);
    return () => {
      for (const [name, value] of [
        ["data-theme", before.theme],
        ["data-scene", before.scene],
      ] as const) {
        if (value === null) root.removeAttribute(name);
        else root.setAttribute(name, value);
      }
    };
  }, [theme, scene]);
}

export function TokensPage({
  search,
  onSearch,
}: {
  search: TokensSearch;
  onSearch: (next: TokensSearch) => void;
}) {
  const prefersLight = useDevicePrefersLight();
  useRootAttributes(search.theme, search.scene);
  const resolved: ThemeName =
    search.theme === "auto" ? (prefersLight ? "light" : "dark") : search.theme;
  const usesScene = sceneThemes.includes(resolved);
  const theme = themes[resolved];
  const scene = scenes.find((s) => s.name === search.scene) ?? scenes[0];
  if (scene === undefined) throw new Error("no scenes");
  const surfaces = theme.fixed ?? (resolved === "dark" ? scene.dark : scene.light);

  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-4 pb-24 font-sans">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4">
        <h1 className="font-serif text-title">Design tokens</h1>
        <a href="/" className="flex min-h-11 items-center px-2 underline underline-offset-4">
          Back to Home
        </a>
      </header>
      <p className="max-w-prose text-body text-text-2">
        The colours, type and motion of the app, as its classes use them, and the report of every
        contrast and colour-blindness check. Change the theme or the scene to see the whole app’s
        colours change; both are kept in the address.
      </p>

      <form
        className="mt-4 flex flex-wrap items-end gap-4"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <label className="block text-label">
          Theme
          <select
            className="mt-1 block min-h-11 rounded-md border border-edge bg-raised px-3 text-body"
            value={search.theme}
            onChange={(e) => {
              const next = themeChoices.find((t) => t === e.target.value);
              if (next !== undefined) onSearch({ ...search, theme: next });
            }}
          >
            {themeChoices.map((t) => (
              <option key={t} value={t}>
                {themeLabels[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-label">
          Scene
          <select
            className="mt-1 block min-h-11 rounded-md border border-edge bg-raised px-3 text-body disabled:opacity-60"
            value={search.scene}
            disabled={!usesScene}
            onChange={(e) => {
              onSearch({ ...search, scene: e.target.value });
            }}
          >
            {scenes.map((s) => (
              <option key={s.name} value={s.name}>
                {sceneLabel(s.name)}
              </option>
            ))}
          </select>
        </label>
        {!usesScene && (
          <p className="max-w-xs text-label text-muted">
            {themeLabels[resolved]} ignores the scene: its surfaces are fixed.
          </p>
        )}
      </form>

      <Summary resolved={resolved} />
      <Colours resolved={resolved} surfaces={surfaces} />
      <TypeSection />
      <Bands resolved={resolved} />
      <Motion />
      <ContrastTable resolved={resolved} scene={usesScene ? scene.name : null} />
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="font-serif text-section">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------- the summary

function Summary({ resolved }: { resolved: ThemeName }) {
  const all = report.totals;
  const mine = report.themeTotals[resolved];
  return (
    <section aria-labelledby="summary" className="mt-8 rounded-lg border border-line bg-raised p-4">
      <h2 id="summary" className="font-serif text-section">
        Contrast report
      </h2>
      <p role="status" className="mt-2 text-lead">
        {all.failed === 0
          ? `All ${formatWhole(all.gated)} checks pass.`
          : `${formatWhole(all.failed)} of ${formatWhole(all.gated)} checks fail.`}
      </p>
      <p className="mt-1 text-body text-text-2">
        {themeLabels[resolved]}: {formatWhole(mine.passed)} of {formatWhole(mine.gated)} pass,{" "}
        {formatWhole(mine.decoration)} decoration rows are shown but never gated. Every scene is
        checked in Dark and in Light; the report below is for the scene chosen above.
      </p>
      <table className="mt-3 w-full text-left text-label">
        <caption className="sr-only">Checks passed, by theme</caption>
        <thead>
          <tr>
            <th scope="col" className="py-1 pr-4 font-medium">
              Theme
            </th>
            <th scope="col" className="py-1 pr-4 font-medium">
              Passed
            </th>
            <th scope="col" className="py-1 font-medium">
              Failed
            </th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(report.themeTotals) as ThemeName[]).map((t) => (
            <tr key={t} className="border-t border-line">
              <th scope="row" className="py-1 pr-4 font-normal">
                {themeLabels[t]}
              </th>
              <td className="py-1 pr-4">
                {formatWhole(report.themeTotals[t].passed)} of{" "}
                {formatWhole(report.themeTotals[t].gated)}
              </td>
              <td className="py-1">{formatWhole(report.themeTotals[t].failed)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ------------------------------------------------------------------- colours

interface Swatch {
  name: string;
  variable: string;
  hex: string;
  use: string;
}

function Colours({
  resolved,
  surfaces,
}: {
  resolved: ThemeName;
  surfaces: { ground: string; raised: string; line: string };
}) {
  const t = themes[resolved];
  const list: Swatch[] = [
    { name: "ground", variable: "--ground", hex: surfaces.ground, use: "The page (bg-ground)" },
    {
      name: "raised",
      variable: "--raised",
      hex: surfaces.raised,
      use: "Panels, tracks (bg-raised)",
    },
    {
      name: "line",
      variable: "--line",
      hex: surfaces.line,
      use: "Decoration only, about 2:1 (border-line)",
    },
    { name: "text", variable: "--text", hex: t.text, use: "Writing (text-text)" },
    { name: "text 2", variable: "--text-2", hex: t.text2, use: "Softer writing (text-text-2)" },
    { name: "muted", variable: "--muted", hex: t.muted, use: "Quiet writing (text-muted)" },
    {
      name: "edge",
      variable: "--edge",
      hex: t.edge,
      use: "Outlines of controls, 3:1 (border-edge)",
    },
    {
      name: "action",
      variable: "--action",
      hex: t.action,
      use: "Log reading, primary buttons (bg-action)",
    },
    {
      name: "action ink",
      variable: "--action-ink",
      hex: t.actionInk,
      use: "Links and action text (text-action-ink)",
    },
    {
      name: "action outline",
      variable: "--action-edge",
      hex: t.actionEdge,
      use: "Outline of an action fill (border-action-edge)",
    },
    { name: "focus", variable: "--focus", hex: t.focus, use: "The keyboard focus ring" },
    { name: "reading now", variable: "--reading", hex: t.reading, use: "Reading now (bg-reading)" },
    {
      name: "reading outline",
      variable: "--reading-edge",
      hex: t.readingEdge,
      use: "Its outline (border-reading-edge)",
    },
    {
      name: "wood",
      variable: "--wood",
      hex: t.wood.body,
      use: "The shelf (wood-top and wood-dark too)",
    },
    ...t.spirits.map((hex, i) => ({
      name: `spirit ${formatWhole(i + 1)}`,
      variable: `--spirit-${String(i + 1)}`,
      hex,
      use: i === 0 ? "The bar's start (bg-spirit-1 … 7)" : "The bar's fill",
    })),
  ];
  return (
    <Section id="colours" title="Colours">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((s) => (
          <li key={s.name} className="flex gap-3 rounded-lg border border-line bg-raised p-3">
            <span
              aria-hidden="true"
              className="h-12 w-12 shrink-0 rounded-md border border-edge"
              style={{ background: `var(${s.variable})` }}
            />
            <span className="min-w-0">
              <span className="block text-body font-medium">{s.name}</span>
              <span className="block text-label text-text-2">{s.hex}</span>
              <span className="block text-label text-muted">{s.use}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 max-w-prose text-label text-muted">
        Photos and covers use the filter below; in Black and white it is{" "}
        <code className="font-mono">grayscale(1)</code>. This theme’s:{" "}
        <code className="font-mono">{t.mediaFilter}</code>.
      </p>
    </Section>
  );
}

// ---------------------------------------------------------------------- type

function TypeSection() {
  return (
    <Section id="type" title="Type">
      <p className="text-label text-muted">
        Alegreya ({fontFamilies.serif.split(",")[0]}) for greetings, titles and numbers; Alegreya
        Sans for everything else; Bodoni Moda 500 for a big day number only. Sizes are the phone’s
        and the laptop’s (the laptop’s start above 700 px).
      </p>
      <div className="mt-4 space-y-5">
        <p className="font-display text-display font-medium">165</p>
        <p className="font-serif text-greeting">Good evening, Bobi</p>
        <p className="font-serif text-title font-medium">A title in Alegreya 500</p>
        <p className="font-serif text-section font-medium">A section heading</p>
        <p className="text-date font-medium text-text-2">Saturday, 12 Dec 2026</p>
        <p className="text-lead">A lead line in Alegreya Sans.</p>
        <p className="text-body">
          Body text in Alegreya Sans 400, and{" "}
          <strong className="font-medium">500 for labels</strong>. Letters outside plain Latin load
          only when a page has one: ā ē ī ō ū Ā Ē Ī Ō Ū.
        </p>
        <p className="text-label font-medium text-muted">A label, Alegreya Sans 500</p>
      </div>
      <table className="mt-5 w-full text-left text-label">
        <caption className="sr-only">Type sizes</caption>
        <thead>
          <tr>
            <th scope="col" className="py-1 pr-4 font-medium">
              Name (class)
            </th>
            <th scope="col" className="py-1 pr-4 font-medium">
              Phone
            </th>
            <th scope="col" className="py-1 pr-4 font-medium">
              Laptop
            </th>
            <th scope="col" className="py-1 font-medium">
              Line height
            </th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(typeSizes).map(([name, s]) => (
            <tr key={name} className="border-t border-line">
              <th scope="row" className="py-1 pr-4 font-normal">
                text-{name}
              </th>
              <td className="py-1 pr-4">{s.phone}</td>
              <td className="py-1 pr-4">{s.laptop}</td>
              <td className="py-1">{formatDecimal(s.line)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

// --------------------------------------------------------------- score bands

function Bands({ resolved }: { resolved: ThemeName }) {
  const t = themes[resolved];
  const b = report.bands.find((x) => x.theme === resolved);
  if (b === undefined) throw new Error("no band report");
  const outline = t.bandOutline !== null;
  return (
    <Section id="bands" title="Score bands">
      <p className="max-w-prose text-body text-text-2">
        Seven bands, fixed by the rules; only their colours belong to the theme. The number always
        shows; the band is named by its range, never by a colour, in the tooltip and for screen
        readers.
        {outline &&
          " This theme draws an outline round each chip, because the fills alone are under 3:1 on its surfaces."}
      </p>
      <ul className="mt-4 flex flex-wrap gap-3">
        {scoreSamples.map((score, i) => {
          const n = i + 1;
          const style: CSSProperties = {
            background: `var(--band-${String(n)})`,
            color: `var(--band-${String(n)}-ink)`,
            border: "2px solid var(--band-outline)",
          };
          const range = bandRanges[i] ?? "";
          return (
            <li key={score} className="text-center">
              <span
                role="img"
                aria-label={`Score ${formatDecimal(score)}, score band ${range}`}
                title={`Score band ${range}`}
                className="inline-flex min-h-11 min-w-16 items-center justify-center rounded-full px-4 text-body font-medium"
                style={style}
              >
                {formatDecimal(score)}
              </span>
              <span className="mt-1 block text-label text-muted">{range}</span>
              <span className="block text-label text-muted">{bandColourNames[i]}</span>
            </li>
          );
        })}
      </ul>

      <h3 className="mt-8 font-serif text-lead font-medium">
        The same bands, seen with colour blindness
      </h3>
      <p className="mt-1 max-w-prose text-label text-muted">
        The fills as three kinds of colour blindness show them (Machado, Oliveira and Fernandes
        2009, whole deficiency). Neighbouring bands must stay at least{" "}
        {formatDecimal(String(b.need))} apart (CIEDE2000; about 2 is the least anyone can tell
        apart, 10 is plainly different).
      </p>
      <div className="mt-3 space-y-3">
        {(Object.keys(visionNames) as (keyof typeof visionNames)[]).map((vision) => (
          <div key={vision}>
            <p className="text-label font-medium">{visionNames[vision]}</p>
            <ul
              className="mt-1 flex gap-1"
              aria-label={`Band colours with ${visionNames[vision].toLowerCase()}`}
            >
              {b.simulated[vision].map((hex, i) => (
                <li
                  key={hex + String(i)}
                  className="h-9 flex-1 rounded-sm border border-edge"
                  style={{ background: hex }}
                  title={`Score band ${bandRanges[i] ?? ""}`}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
      <table className="mt-4 w-full text-left text-label">
        <caption className="mb-1 text-left text-muted">
          How far apart each band looks from the next (needs {formatDecimal(String(b.need))} or
          more)
        </caption>
        <thead>
          <tr>
            <th scope="col" className="py-1 pr-3 font-medium">
              Vision
            </th>
            {bandRanges.slice(0, 6).map((r, i) => (
              <th key={r} scope="col" className="py-1 pr-3 font-medium">
                {r} to {bandRanges[i + 1]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(Object.keys(visionNames) as (keyof typeof visionNames)[]).map((vision) => (
            <tr key={vision} className="border-t border-line">
              <th scope="row" className="py-1 pr-3 font-normal">
                {visionNames[vision]}
              </th>
              {b.gaps
                .filter((g) => g.vision === vision)
                .map((g) => (
                  <td key={g.from} className="py-1 pr-3">
                    {formatDecimal(g.shown)}
                    {!g.pass && " (fails)"}
                  </td>
                ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

// -------------------------------------------------------------------- motion

function Motion() {
  const [run, setRun] = useState(false);
  return (
    <Section id="motion" title="Motion">
      <p className="max-w-prose text-body text-text-2">
        Durations and curves taken from concept 3. Only transform and opacity ever move. The
        device’s reduce-motion makes every duration 0, so Play jumps at once when it is on.
      </p>
      <button
        type="button"
        aria-pressed={run}
        onClick={() => {
          setRun((r) => !r);
        }}
        className="mt-3 min-h-11 rounded-md border border-action-edge bg-action px-5 font-medium text-on-action"
      >
        Play
      </button>
      <ul className="mt-4 space-y-3">
        {Object.entries(durations).map(([name, ms]) => (
          <li key={name} className="flex items-center gap-3 text-label">
            <span className="w-40 shrink-0">
              {name}: {formatWhole(ms)} ms
            </span>
            <span
              className="relative h-6 flex-1 rounded-full bg-raised"
              style={{ containerType: "inline-size" }}
            >
              <span
                aria-hidden="true"
                className="absolute left-0 top-0 h-6 w-6 rounded-full bg-action"
                style={{
                  transform: run ? "translateX(calc(100cqw - 100%))" : "none",
                  transitionProperty: "transform",
                  transitionDuration: `var(--dur-${name})`,
                  transitionTimingFunction: "var(--ease-glide)",
                }}
              />
            </span>
          </li>
        ))}
      </ul>
      <ul className="mt-4 space-y-3">
        {Object.entries(curves).map(([name, value]) => (
          <li key={name} className="flex items-center gap-3 text-label">
            <span className="w-40 shrink-0">{name}</span>
            <span
              className="relative h-6 flex-1 rounded-full bg-raised"
              style={{ containerType: "inline-size" }}
            >
              <span
                aria-hidden="true"
                className="absolute left-0 top-0 h-6 w-6 rounded-full bg-spirit-5"
                style={{
                  transform: run ? "translateX(calc(100cqw - 100%))" : "none",
                  transitionProperty: "transform",
                  transitionDuration: "var(--dur-reveal)",
                  transitionTimingFunction: value,
                }}
              />
            </span>
            <code className="hidden font-mono sm:inline">{value}</code>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------------ contrast table

function ContrastTable({ resolved, scene }: { resolved: ThemeName; scene: string | null }) {
  const rows = report.checks.filter((c) => c.theme === resolved && c.scene === scene);
  const ordered = [
    ...rows.filter((c) => c.gated && !c.pass),
    ...rows.filter((c) => c.gated && c.pass),
    ...rows.filter((c) => !c.gated),
  ];
  return (
    <Section
      id="contrast"
      title={`Every check, ${themeLabels[resolved]}${scene === null ? "" : `, ${sceneLabel(scene)}`}`}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-label">
          <caption className="sr-only">Contrast checks</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 pr-3 font-medium">
                Check
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Sample
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Ratio
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Needs
              </th>
              <th scope="col" className="py-1 font-medium">
                Result
              </th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((c) => (
              <tr key={`${c.group}/${c.name}`} className="border-t border-line align-middle">
                <th scope="row" className="py-1 pr-3 font-normal">
                  <span className="text-muted">{c.group}: </span>
                  {c.name}
                </th>
                <td className="py-1 pr-3">
                  <span
                    aria-hidden="true"
                    className="inline-block min-w-12 rounded-sm border border-edge px-2 text-center text-body"
                    style={{ color: c.fg, background: c.bg }}
                  >
                    Aa
                  </span>
                </td>
                <td className="py-1 pr-3">{c.shown}</td>
                <td className="py-1 pr-3">{formatDecimal(String(c.need))}:1</td>
                <td className="py-1">{c.gated ? (c.pass ? "Pass" : "Fail") : "Decoration"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
