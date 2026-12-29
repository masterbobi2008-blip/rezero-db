import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// Every style file a visit has met stays loaded, so a name the scene and a page both use reaches
// from one into the other: after Home, the chart on Stats stood in a tall dark box, because both
// had an `st-stage`. The scene's names are its own; only the paintings' loops are shared.

const root = join(import.meta.dirname, "..");

function names(file: string): Set<string> {
  const css = readFileSync(join(root, file), "utf8").replaceAll(/\/\*[\s\S]*?\*\//g, "");
  return new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1] ?? ""));
}

const pages = readdirSync(join(root, "pages"), { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".css"))
  .map((f) => `pages/${f.replaceAll("\\", "/")}`);

test("no page uses a style name of the scene's", () => {
  expect(pages.length).toBeGreaterThan(10);
  const scene = names("scenes/stage.css");
  for (const loop of ["sc-pulse", "sc-twinkle"]) scene.delete(loop);
  const both = pages.flatMap((p) => [...names(p)].filter((n) => scene.has(n)).map((n) => [p, n]));
  expect(both).toEqual([]);
});

test("Stats and the story page have no style name in common", () => {
  const story = new Set([...names("pages/story/story.css"), ...names("pages/story/parts.css")]);
  expect(
    [...names("pages/stats/stats.css")].filter((n) => story.has(n) && !/^(lg|sl)-/.test(n)),
  ).toEqual([]);
});
