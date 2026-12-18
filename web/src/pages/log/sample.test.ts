import { describe, expect, it } from "vitest";
import { sampleItems, sampleSessions, stateKeys, stateFrom, stateStart } from "./sample";

describe("the log page's samples", () => {
  it("has no volume above 6 and every other title is invented", () => {
    for (const item of sampleItems) {
      const match = /^Volume (\d+)$/.exec(item.title);
      if (match?.[1] !== undefined) expect(Number(match[1])).toBeLessThanOrEqual(6);
    }
    expect(sampleItems.filter((i) => i.kind === "volume").length).toBe(6);
  });

  it("only logs sessions on items that exist", () => {
    for (const s of sampleSessions) {
      expect(sampleItems.some((i) => i.id === s.itemId)).toBe(true);
    }
  });

  it("has a start for every state, and an unknown state means the opening one", () => {
    for (const key of stateKeys) {
      expect(sampleItems.some((i) => i.id === stateStart(key).form.itemId)).toBe(true);
    }
    expect(stateFrom("nonsense")).toBe("opening");
    expect(stateFrom(undefined)).toBe("opening");
    expect(stateFrom("overlap")).toBe("overlap");
    expect(stateStart("offline").offline).toBe(true);
  });
});
