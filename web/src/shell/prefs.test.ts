import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyMotion,
  effectiveMotion,
  getEffectiveMotion,
  getInstalledPreview,
  getMotionLevel,
  motionConfigValue,
  setInstalledPreview,
  setMotionLevel,
} from "./prefs";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.motion;
  vi.unstubAllGlobals();
});

function deviceReducesMotion(reduces: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduces && query === "(prefers-reduced-motion: reduce)",
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe("the motion level", () => {
  it("is Full until a person chooses, and keeps the choice on this device", () => {
    expect(getMotionLevel()).toBe("full");
    setMotionLevel("reduced");
    expect(getMotionLevel()).toBe("reduced");
    expect(localStorage.getItem("rezero.motion")).toBe("reduced");
    setMotionLevel("off");
    expect(getMotionLevel()).toBe("off");
  });

  it("falls back to Full for a stored word it does not know", () => {
    localStorage.setItem("rezero.motion", "wild");
    expect(getMotionLevel()).toBe("full");
  });

  it("is written on the page's root, where the CSS reads it", () => {
    setMotionLevel("reduced");
    expect(document.documentElement.dataset.motion).toBe("reduced");
    setMotionLevel("full");
    expect(document.documentElement.dataset.motion).toBe("full");
  });

  it("is always Off when the device asks for less motion, whatever was chosen", () => {
    expect(effectiveMotion("full", true)).toBe("off");
    expect(effectiveMotion("reduced", true)).toBe("off");
    expect(effectiveMotion("full", false)).toBe("full");
    deviceReducesMotion(true);
    setMotionLevel("full");
    expect(getMotionLevel()).toBe("full"); // the choice is kept…
    expect(getEffectiveMotion()).toBe("off"); // …but the device wins
    applyMotion();
    expect(document.documentElement.dataset.motion).toBe("off");
  });

  it("tells the Motion module to follow the device only at Full", () => {
    expect(motionConfigValue("full")).toBe("user");
    expect(motionConfigValue("reduced")).toBe("always");
    expect(motionConfigValue("off")).toBe("always");
  });

  it("copes with a browser that blocks storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(getMotionLevel()).toBe("full");
    expect(() => {
      setMotionLevel("off");
    }).not.toThrow();
  });
});

describe("the installed-app preview", () => {
  it("is off until switched on, and kept on this device", () => {
    expect(getInstalledPreview()).toBe(false);
    setInstalledPreview(true);
    expect(getInstalledPreview()).toBe(true);
    setInstalledPreview(false);
    expect(getInstalledPreview()).toBe(false);
  });
});
