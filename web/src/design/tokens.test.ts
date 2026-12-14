/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCss, buildReport, serializeReport } from "./tools/build.ts";
import { deltaE2000, simulate, toLab, visions } from "./tools/colour-blind.ts";
import { contrast, ratioText } from "./tools/contrast.ts";
import { bandColourNames, bandRanges, scenes, themeNames, themes } from "./tokens";

// The committed files, read as they are on disk.
const tokensCss = readFileSync(`${import.meta.dirname}/tokens.gen.css`, "utf8");
const reportText = readFileSync(`${import.meta.dirname}/report.gen.json`, "utf8");

describe("the colour maths", () => {
  it("gives WCAG's reference ratios", () => {
    expect(contrast("#000000", "#ffffff")).toBe(21);
    expect(contrast("#ffffff", "#ffffff")).toBe(1);
    // #777777 on white is the textbook near miss: 4.48, so under 4.5.
    expect(contrast("#777777", "#ffffff")).toBeGreaterThan(4.47);
    expect(contrast("#777777", "#ffffff")).toBeLessThan(4.5);
    expect(contrast("#777777", "#ffffff")).toBe(contrast("#ffffff", "#777777"));
  });

  it("never rounds a ratio up in its text", () => {
    expect(ratioText(4.478)).toBe("4.4:1");
    expect(ratioText(4.5)).toBe("4.5:1");
    expect(ratioText(21)).toBe("21.0:1");
  });

  it("matches the published CIEDE2000 test pairs (Sharma, Wu and Dalal)", () => {
    expect(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
    expect(deltaE2000([50, 3.1571, -77.2803], [50, 0, -82.7485])).toBeCloseTo(2.8615, 3);
    expect(deltaE2000([50, 2.5, 0], [50, 0, -2.5])).toBeCloseTo(4.3065, 3);
  });

  it("keeps white white and greys grey for every kind of colour blindness", () => {
    for (const vision of visions) {
      expect(simulate("#ffffff", vision)).toBe("#ffffff");
      expect(simulate("#808080", vision)).toMatch(/^#7f7f7f|^#808080|^#818181/);
    }
    expect(toLab("#ffffff")[0]).toBeCloseTo(100, 3);
  });

  it("sees red and green nearly alike with protanopia, which is why the bands are checked", () => {
    expect(deltaE2000(toLab("#e76258"), toLab("#7acb7c"))).toBeGreaterThan(30);
    const a = toLab(simulate("#e76258", "protanopia"));
    const b = toLab(simulate("#7acb7c", "protanopia"));
    expect(deltaE2000(a, b)).toBeLessThan(30);
  });
});

describe("the generated files", () => {
  it("are up to date: run `npm run gen:tokens` and commit when this fails", () => {
    expect(tokensCss).toBe(buildCss());
    expect(reportText).toBe(serializeReport(buildReport()));
  });

  it("pass every gated check (AA text 4.5:1, 3:1 outlines, bands apart)", () => {
    const report = buildReport();
    const failedChecks = report.checks
      .filter((c) => c.gated && !c.pass)
      .map((c) => `${c.theme}/${c.scene ?? "-"} ${c.name}: ${c.shown}, needs ${String(c.need)}`);
    const failedGaps = report.bands.flatMap((b) =>
      b.gaps
        .filter((g) => !g.pass)
        .map((g) => `${b.theme} ${g.vision} band ${String(g.from + 1)}: ${g.shown}`),
    );
    expect([...failedChecks, ...failedGaps]).toEqual([]);
    expect(report.totals.failed).toBe(0);
    // Every scene in Dark and in Light, and the two fixed themes, so nothing was skipped.
    expect(report.checks.some((c) => c.theme === "dark" && c.scene === "winter-night")).toBe(true);
    expect(report.checks.some((c) => c.theme === "light" && c.scene === "spring-morning")).toBe(
      true,
    );
    expect(report.checks.some((c) => c.theme === "mono" && c.scene === null)).toBe(true);
  });

  it("can fail: a muted colour that is too faint is reported, not hidden", () => {
    const original = themes.dark.muted;
    themes.dark.muted = "#3a3a4a";
    try {
      const report = buildReport();
      expect(report.totals.failed).toBeGreaterThan(0);
      expect(report.checks.some((c) => c.name === "muted on ground" && !c.pass)).toBe(true);
    } finally {
      themes.dark.muted = original;
    }
  });
});

describe("the tokens", () => {
  it("keep Bobi's picks exactly: the seven spirit colours and the twelve dark palettes", () => {
    expect(themes.dark.spirits).toEqual([
      "#4f7cff",
      "#bfddf7",
      "#9aa8ff",
      "#b9a0f0",
      "#7cc8ff",
      "#4fe0e8",
      "#2ef2ff",
    ]);
    expect(themes.dark.action).toBe("#2ef2ff");
    expect(themes.dark.onAction).toBe("#06202a");
    expect(themes.dark.reading).toBe("#f0c86a");
    expect(themes.dark.text).toBe("#eef2f7");
    expect(themes.dark.text2).toBe("#c9d3de");
    expect(themes.dark.muted).toBe("#97a6b5");
    expect(scenes.map((s) => [s.name, s.dark.ground, s.dark.raised, s.dark.line])).toEqual([
      ["spring-morning", "#2a1e2b", "#36283a", "#5e4a63"],
      ["spring-day", "#0f2c2a", "#153a37", "#2f6a63"],
      ["spring-evening", "#2b2340", "#362c50", "#5d4f86"],
      ["summer-morning", "#1c2a36", "#243645", "#46627a"],
      ["summer-day", "#0f2f22", "#153d2c", "#2e6e4f"],
      ["summer-evening", "#1c1b3a", "#25244a", "#4a477e"],
      ["autumn-morning", "#2b2018", "#382a20", "#6a4c34"],
      ["autumn-day", "#142a38", "#1a3546", "#355f78"],
      ["autumn-evening", "#2a1528", "#361c33", "#63385c"],
      ["winter-morning", "#1d2433", "#262f42", "#4c5b78"],
      ["winter-day", "#17262f", "#1f313d", "#3f5e70"],
      ["winter-night", "#0b1228", "#121b36", "#2e3f6e"],
    ]);
  });

  it("keep Bobi's button picks (phase 18) and gate every pair they make", () => {
    expect(themes.dark.actionDeep).toBe("#0f3440");
    expect(themes.dark.onActionDeep).toBe("#c8f7ff");
    expect(themes.dark.danger).toBe("#f27d86");
    expect(themes.dark.dangerInk).toBe("#f27d86");
    const report = buildReport();
    for (const name of themeNames) {
      const mine = report.checks.filter((c) => c.theme === name);
      // One text check per scene (or one for a fixed theme), and each is gated.
      const scenesOfTheme = new Set(mine.map((c) => c.scene));
      for (const scene of scenesOfTheme) {
        const here = mine.filter((c) => c.scene === scene);
        for (const wanted of [
          "primary button text on its fill",
          "danger text on ground",
          "danger text on raised",
          "danger outline on ground",
          "danger outline on raised",
        ]) {
          const found = here.find((c) => c.name === wanted);
          expect(found?.gated, `${name}/${scene ?? "-"} ${wanted}`).toBe(true);
        }
      }
    }
    // "Filled shapes are scores": the primary fill is never as light as the lightest band's fill.
    for (const name of ["dark", "contrast", "mono"] as const) {
      const fill = themes[name].actionDeep;
      expect(contrast(fill, "#000000")).toBeLessThan(
        contrast(themes[name].bands[6].fill, "#000000"),
      );
    }
  });

  it("have seven bands in every theme, named by range and never by a colour", () => {
    for (const name of themeNames) expect(themes[name].bands).toHaveLength(7);
    expect(bandRanges).toEqual([
      "0–1.99",
      "2–3.99",
      "4–4.99",
      "5–5.99",
      "6–7.99",
      "8–8.99",
      "9–10",
    ]);
    expect(bandColourNames).toEqual([
      "red",
      "orange",
      "yellow",
      "green",
      "teal",
      "ocean",
      "sapphire",
    ]);
    // The words used for a label come from the ranges alone.
    for (const range of bandRanges) expect(range).not.toMatch(/[a-z]/i);
  });

  it("turn Black and white into seven grey steps that stay in order", () => {
    const greys = themes.mono.bands.map((b) => b.fill);
    for (const hex of greys) expect(hex).toMatch(/^#([0-9a-f]{2})\1\1$/);
    expect([...greys].sort()).toEqual(greys);
    expect(themes.mono.mediaFilter).toBe("grayscale(1)");
  });

  it("turn into CSS with the switch, the scenes, Automatic and reduce-motion", () => {
    for (const name of themeNames) expect(tokensCss).toContain(`[data-theme="${name}"]`);
    for (const s of scenes) expect(tokensCss).toContain(`[data-scene="${s.name}"]`);
    expect(tokensCss).toContain("@media (prefers-color-scheme: light)");
    expect(tokensCss).toContain(":root:not([data-theme])");
    expect(tokensCss).toContain("@theme inline");
    expect(tokensCss).toMatch(
      /prefers-reduced-motion: reduce\) \{\s+:root \{[^}]*--dur-press: 0ms;/,
    );
    // The motion switch (phase 19): Off stops every duration, Reduced the long ones.
    expect(tokensCss).toMatch(/:root\[data-motion="off"\] \{\s+--dur-press: 0ms;/);
    expect(tokensCss).toMatch(
      /:root\[data-motion="reduced"\] \{\s+--dur-reveal: 0ms;\s+--dur-stagger: 0ms;\s+\}/,
    );
    expect(tokensCss).not.toContain("--c-canvas");
  });
});
