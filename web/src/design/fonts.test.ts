/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The app's fonts (phase 17): served with the app, small, free to use.
const dir = `${import.meta.dirname}/fonts`;
const css = readFileSync(`${import.meta.dirname}/fonts.css`, "utf8");
const files = readdirSync(dir).filter((f) => f.endsWith(".woff2"));
const size = (f: string) => statSync(`${dir}/${f}`).size;

describe("the fonts", () => {
  it("come with their licence", () => {
    expect(readFileSync(`${dir}/OFL.txt`, "utf8")).toContain("SIL OPEN FONT LICENSE");
  });

  it("are all used by fonts.css, and fonts.css uses nothing else", () => {
    const used = [...css.matchAll(/url\("\.\/fonts\/([^"]+)"\)/g)].map((m) => m[1]);
    expect([...used].sort()).toEqual([...files].sort());
  });

  it("stay small: no file over 50 KB, the latin files (what every page loads) under 110 KB", () => {
    for (const f of files) expect(size(f), f).toBeLessThanOrEqual(50_000);
    const latin = files
      .filter((f) => f.endsWith("-latin.woff2"))
      .reduce((sum, f) => sum + size(f), 0);
    expect(latin).toBeLessThanOrEqual(110_000);
  });

  it("have a latin and a latin-ext file for each face, so macrons (ō, ū) are covered", () => {
    for (const face of [
      "Alegreya-400-500",
      "AlegreyaSans-400",
      "AlegreyaSans-500",
      "BodoniModa-500",
    ]) {
      expect(files).toContain(`${face}-latin.woff2`);
      expect(files).toContain(`${face}-latin-ext.woff2`);
    }
    // ō (U+014D) and ū (U+016B) are in the latin-ext range, not the latin one.
    expect(css).toMatch(/latin-ext[\s\S]*?unicode-range:\s*U\+0100-02BA/);
  });

  it("load only the weights the design uses, Bodoni Moda for the big number only", () => {
    const weights = [...css.matchAll(/font-family: "([^"]+)";[\s\S]*?font-weight: ([^;]+);/g)].map(
      (m) => `${m[1] ?? ""} ${m[2] ?? ""}`,
    );
    expect(new Set(weights)).toEqual(
      new Set(["Alegreya 400 500", "Alegreya Sans 400", "Alegreya Sans 500", "Bodoni Moda 500"]),
    );
    expect(css).not.toContain("googleapis");
    expect(css).not.toContain("http");
  });
});
