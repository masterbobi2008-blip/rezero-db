import { describe, expect, it } from "vitest";
import { estimate, filesNeededBy, findKey, limits, network, type Manifest } from "./speed";

// The speed budget's maths, on a made-up manifest (phase 29, PERF-5).
const manifest: Manifest = {
  "index.html": { file: "assets/index.js", css: ["assets/index.css"], dynamicImports: ["page"] },
  page: { file: "assets/page.js", css: ["assets/page.css"], imports: ["index.html", "_shared.js"] },
  "_shared.js": { file: "assets/shared.js", imports: ["index.html"] },
  "src/routes/index.tsx?tsr-split=component": {
    file: "assets/home.js",
    imports: ["index.html", "_shared.js", "_late.js"],
  },
  "_late.js": { file: "assets/late.js", imports: ["_shared.js"], css: ["assets/late.css"] },
};

describe("what a page needs at once", () => {
  it("lists a chunk's own file, its CSS and what it imports, each once", () => {
    expect(filesNeededBy(manifest, "page")).toEqual([
      "assets/index.js",
      "assets/index.css",
      "assets/shared.js",
      "assets/page.js",
      "assets/page.css",
    ]);
  });

  it("does not follow a dynamic import: it loads later", () => {
    expect(filesNeededBy(manifest, "index.html")).toEqual(["assets/index.js", "assets/index.css"]);
  });

  it("follows imports of imports", () => {
    expect(filesNeededBy(manifest, findKey(manifest, "src/routes/index.tsx"))).toContain(
      "assets/late.css",
    );
  });

  it("says so when the manifest has no such entry", () => {
    expect(() => findKey(manifest, "nowhere")).toThrow(/no entry/);
    expect(() => filesNeededBy(manifest, "nowhere")).toThrow(/no entry/);
  });
});

describe("the time until Home is usable", () => {
  const parts = { document: 0, app: 0, page: 0, scene: 0 };

  it("is four round trips and the API's time twice when nothing is big", () => {
    const e = estimate(parts, 300);
    // page, app, (chunk | session), (view | scene)
    expect(e.totalMs).toBe(150 + 150 + (150 + 300) + (150 + 300));
  });

  it("counts a step that overlaps another once: the longer one", () => {
    const small = estimate({ ...parts, page: 10_000 }, 300);
    expect(small.totalMs).toBe(estimate(parts, 300).totalMs); // 200 ms of chunk < 450 ms of session
    const big = estimate({ ...parts, page: 200_000 }, 300); // 1150 ms
    expect(big.steps[2]?.ms).toBe(network.roundTripMs + 1000);
  });

  it("grows with the bytes at 200 KB a second", () => {
    const base = estimate(parts, 300).totalMs;
    expect(estimate({ ...parts, app: 100_000 }, 300).totalMs - base).toBe(500);
  });

  it("holds Bobi's two seconds at the limits' own API time for what the limits allow, or the limits are too loose", () => {
    // The sizes at their ceilings may not fit in two seconds (the time limit is the binding
    // one), but the API's ceiling alone with an empty page must leave room.
    expect(estimate(parts, limits.apiMs).totalMs).toBeLessThan(limits.totalMs);
  });
});
