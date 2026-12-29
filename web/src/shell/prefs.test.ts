import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyMotion,
  applyTextSize,
  effectiveMotion,
  getEffectiveMotion,
  getInstalledPreview,
  getMotionLevel,
  getTextSize,
  motionConfigValue,
  setInstalledPreview,
  setMotionLevel,
  setStartPage,
  setTextSize,
  startPrefs,
} from "./prefs";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.motion;
  document.documentElement.style.fontSize = "";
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

describe("the text size", () => {
  it("is 100% until chosen, and reaches the page's root only when it is applied", () => {
    expect(getTextSize()).toBe("100");
    setTextSize("130");
    expect(getTextSize()).toBe("130");
    expect(document.documentElement.style.fontSize).toBe("");
    applyTextSize();
    expect(document.documentElement.style.fontSize).toBe("130%");
    setTextSize("100");
    applyTextSize();
    expect(document.documentElement.style.fontSize).toBe("");
  });

  it("falls back to 100% for a stored word it does not know", () => {
    localStorage.setItem("rezero.text-size", "400");
    expect(getTextSize()).toBe("100");
  });
});

describe("the page the app opens on", () => {
  const visit = (address: string) => {
    window.history.replaceState(null, "", address);
    startPrefs();
    return window.location.pathname + window.location.search;
  };
  beforeEach(() => {
    sessionStorage.clear();
  });
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("is Home until chosen", () => {
    expect(visit("/")).toBe("/");
  });

  it("opens the chosen page at the plain address, once per visit", () => {
    setStartPage("/daily-log");
    expect(visit("/")).toBe("/daily-log");
    // Home, pressed or loaded again in the same visit, stays Home.
    expect(visit("/")).toBe("/");
  });

  it("leaves a link or a shortcut alone", () => {
    setStartPage("/side-content");
    expect(visit("/stats")).toBe("/stats");
    sessionStorage.clear();
    expect(visit("/?scene=winter-day")).toBe("/?scene=winter-day");
  });
});
