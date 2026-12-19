import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(`${import.meta.dirname}/${name}`, "utf8");

describe("the service worker's files", () => {
  it("import only each other, so the built /sw.js is one plain script with no imports", () => {
    for (const name of ["sw.ts", "worker.ts", "rules.ts", "outbox.ts", "store.ts"]) {
      const imports = [...read(name).matchAll(/^import .* from "(.*)";$/gm)].map((m) => m[1]);
      for (const path of imports) expect(path, `${name} imports ${path ?? ""}`).toMatch(/^\.\//);
    }
  });

  it("is never started by the dev server", () => {
    expect(read("register.ts")).toContain("import.meta.env.PROD");
  });
});
