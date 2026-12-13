import { describe, expect, it } from "vitest";
import { sampleFrom, sampleKeys, sampleLabels, samples } from "./sample";

describe("the design concepts' sample data", () => {
  it("is shaped like Home's view and uses no volume above 6", () => {
    for (const key of sampleKeys) {
      const view = samples[key];
      const numbers = [
        view.readingPosition,
        view.shelf.nextVolume ?? 0,
        view.current?.volume ?? 0,
        view.current?.placement ?? 0,
        view.upNext?.volume ?? 0,
        ...view.shelf.volumes.map((v) => v.number),
      ];
      expect(Math.max(...numbers)).toBeLessThanOrEqual(6);
      expect(view.week.days).toHaveLength(7);
    }
  });

  it("has five samples, each with a label", () => {
    expect(sampleKeys).toEqual(["mid", "well", "fresh", "quiet", "volume"]);
    expect(sampleKeys.map((key) => sampleLabels[key])).toEqual([
      "Mid-journey",
      "Well along",
      "Fresh start",
      "Quiet spell",
      "In a volume",
    ]);
  });

  it("falls back to the first sample for an address it doesn't know", () => {
    expect(sampleFrom("nonsense")).toBe("mid");
    expect(sampleFrom(undefined)).toBe("mid");
    expect(sampleFrom("fresh")).toBe("fresh");
    expect(sampleFrom("well")).toBe("well");
    expect(sampleFrom("volume")).toBe("volume");
  });
});
