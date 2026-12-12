import { describe, expect, it } from "vitest";
import { errorIdPattern, newErrorId } from "./errorId";

describe("newErrorId", () => {
  it("makes IDs in gen 1's format", () => {
    for (let i = 0; i < 500; i++) expect(newErrorId()).toMatch(errorIdPattern);
  });
  it("never uses 0, O, 1, I or L", () => {
    const seen = new Set(Array.from({ length: 300 }, () => newErrorId().slice(2)).join(""));
    for (const c of "0O1IL") expect(seen.has(c)).toBe(false);
  });
  it("skips bytes at or above 248, so every character is equally likely", () => {
    // 255 and 248 are skipped; 0 is "2", 30 is "Z", 31 wraps to "2".
    const bytes = [255, 248, 0, 30, 31, 1, 2, 3];
    const id = newErrorId((buffer) => {
      buffer.fill(255);
      buffer.set(bytes);
    });
    expect(id).toBe("E-2Z2345");
  });
});
