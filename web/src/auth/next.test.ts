import { describe, expect, it } from "vitest";
import { safeNext } from "./next";

describe("where sign-in returns to", () => {
  it("accepts the app's own paths", () => {
    expect(safeNext("/account")).toBe("/account");
    expect(safeNext("/stories/abc?tab=notes#top")).toBe("/stories/abc?tab=notes#top");
    expect(safeNext("/")).toBe("/");
  });
  it("sends everything else Home", () => {
    for (const bad of [
      undefined,
      "",
      "https://elsewhere.example/",
      "//elsewhere.example/",
      "/\\elsewhere.example",
      "/a\\b",
      "javascript:alert(1)",
      "account",
      "/sign-in",
      "/sign-in?next=/account",
      "/a\u0000b",
      "/" + "a".repeat(600),
    ]) {
      expect(safeNext(bad)).toBe("/");
    }
  });
});
