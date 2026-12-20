import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const transitions = readFileSync(`${import.meta.dirname}/transitions.css`, "utf8");
const styles = readFileSync(`${import.meta.dirname}/../styles.css`, "utf8");
const dailyLog = readFileSync(`${import.meta.dirname}/../pages/daily-log/daily-log.css`, "utf8");

describe("the motion CSS", () => {
  it("animates only transform and opacity (D11 F5)", () => {
    const keyframes = [...transitions.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n\}/g)];
    expect(keyframes.length).toBeGreaterThanOrEqual(5);
    for (const [, name, body] of keyframes) {
      const properties = [...(body ?? "").matchAll(/^\s+([a-z-]+):/gm)].map((m) => m[1]);
      for (const property of properties) {
        expect(["opacity", "transform"], `${name ?? "?"} animates ${property ?? "?"}`).toContain(
          property,
        );
      }
    }
  });

  it("starts the page transitions only where the device allows motion", () => {
    expect(transitions).toContain("@media (prefers-reduced-motion: no-preference)");
    // The Full animations are inside that block; Reduced and Off rules come after it.
    const full = transitions.indexOf("page-forward)::view-transition-new(root)");
    const guard = transitions.indexOf("@media (prefers-reduced-motion: no-preference)");
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(full).toBeGreaterThan(guard);
  });

  it("gives Off no transition of any kind, even a page's own", () => {
    expect(transitions).toMatch(
      /:root\[data-motion="off"\]::view-transition-group\(\*\),[\s\S]*animation: none !important/,
    );
  });

  it("names the shell's parts so they stay still while the page moves", () => {
    for (const name of ["shell-top", "shell-bottom", "shell-log"]) {
      expect(transitions).toContain(`view-transition-name: ${name}`);
    }
  });

  it("makes motion-safe follow the motion switch, and keeps focus clear of the bars", () => {
    expect(styles).toContain("@custom-variant motion-safe");
    expect(styles).toContain('[data-motion="reduced"], [data-motion="off"]');
    expect(styles).toContain("scroll-padding-top: var(--shell-top)");
    expect(styles).toContain("scroll-padding-bottom: var(--shell-bottom)");
  });
});

describe("the Daily Log's motion CSS (phase 27)", () => {
  it("animates only transform and opacity, in keyframes and transitions", () => {
    const keyframes = [...dailyLog.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n\}/g)];
    expect(keyframes.map((k) => k[1])).toEqual(["dl-wave", "dl-fade", "dl-rise"]);
    for (const [, name, body] of keyframes) {
      const properties = [...(body ?? "").matchAll(/^\s+([a-z-]+):/gm)].map((m) => m[1]);
      for (const property of properties) {
        expect(["opacity", "transform"], `${name ?? "?"} animates ${property ?? "?"}`).toContain(
          property,
        );
      }
    }
    for (const [, value] of dailyLog.matchAll(/transition:\s*([^;]+);/g)) {
      expect(value, `transition: ${value ?? "?"}`).toMatch(/^(opacity|transform)\s/);
    }
  });

  it("plays the wave and the rise at Full only, a fade at Reduced, and nothing at Off", () => {
    const guard = dailyLog.indexOf("@media (prefers-reduced-motion: no-preference)");
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(dailyLog.indexOf("animation: dl-wave")).toBeGreaterThan(guard);
    expect(dailyLog.indexOf("animation: dl-rise")).toBeGreaterThan(guard);
    expect(dailyLog).toMatch(
      /:root\[data-motion="reduced"\] \.dl-dot\[data-wave\] \{\s*animation: dl-fade/,
    );
    expect(dailyLog).toMatch(
      /:root\[data-motion="off"\] :is\(\.dl-dot, \.dl-trash-panel\) \{\s*animation: none !important/,
    );
    expect(dailyLog).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.dl-dot,\s*\.dl-trash-panel \{\s*animation: none !important/,
    );
  });

  it("waits 6 ms a cell, from today back", () => {
    expect(dailyLog).toContain("animation-delay: calc(var(--wave, 0) * 6ms)");
  });
});
