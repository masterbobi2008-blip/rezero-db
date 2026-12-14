import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const transitions = readFileSync(`${import.meta.dirname}/transitions.css`, "utf8");
const styles = readFileSync(`${import.meta.dirname}/../styles.css`, "utf8");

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
