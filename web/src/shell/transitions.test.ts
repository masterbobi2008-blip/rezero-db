import { describe, expect, it } from "vitest";
import {
  isBuilt,
  isDoor,
  menuSections,
  sectionIndex,
  sections,
  type SectionPage,
} from "./sections";
import { pageTransitionTypes, type PageChange } from "./transitions";

function change(from: string | undefined, to: string, pathChanged = true): PageChange {
  return {
    fromLocation: from === undefined ? undefined : { pathname: from },
    toLocation: { pathname: to },
    pathChanged,
  };
}

describe("the order of the sections", () => {
  it("follows the bottom bar: Home, Reading, Log, Side content, Explore", () => {
    expect(sections.map((s) => s.label)).toEqual([
      "Home",
      "Reading",
      "Log",
      "Side content",
      "Explore",
    ]);
    expect(menuSections.map((s) => s.label)).toEqual([
      "Home",
      "Reading",
      "Side content",
      "Explore",
    ]);
  });

  it("puts a page inside a section with it, and everything else after them", () => {
    expect(sectionIndex("/")).toBe(0);
    expect(sectionIndex("/reading")).toBe(1);
    expect(sectionIndex("/reading/anything")).toBe(1);
    expect(sectionIndex("/daily-log")).toBe(1); // part of Reading (phase 27)
    // Every built page of a section with a menu belongs to it, with the pages under it (52.1).
    for (const section of sections.filter(isDoor)) {
      for (const page of (section.pages as readonly SectionPage[]).filter(isBuilt)) {
        expect(sectionIndex(page.to), page.to).toBe(sections.indexOf(section));
        expect(sectionIndex(`${page.to}/x`), page.to).toBe(sections.indexOf(section));
      }
    }
    expect(sectionIndex("/volumes/7")).toBe(1);
    expect(sectionIndex("/rankings")).toBe(3);
    expect(sectionIndex("/daily-logs")).toBe(5);
    expect(sectionIndex("/log")).toBe(2);
    expect(sectionIndex("/side-content")).toBe(3);
    expect(sectionIndex("/explore")).toBe(4);
    expect(sectionIndex("/settings")).toBe(5);
    expect(sectionIndex("/readings")).toBe(5); // not a section's child
  });
});

describe("which page transition a change gets", () => {
  it("moves nothing between the rooms of Settings but the room itself", () => {
    expect(pageTransitionTypes(change("/settings", "/settings/covers"), "full")).toBe(false);
    expect(pageTransitionTypes(change("/settings/log", "/settings/app"), "reduced")).toBe(false);
    expect(pageTransitionTypes(change("/settings", "/whats-new"), "full")).toEqual(["page-fade"]);
  });

  it("is none at all when motion is Off", () => {
    expect(pageTransitionTypes(change("/", "/reading"), "off")).toBe(false);
  });

  it("is none for the first page or a change of the address's search part only", () => {
    expect(pageTransitionTypes(change(undefined, "/"), "full")).toBe(false);
    expect(pageTransitionTypes(change("/reading", "/reading", false), "full")).toBe(false);
  });

  it("is a fade when motion is Reduced, wherever the page lies", () => {
    expect(pageTransitionTypes(change("/", "/explore"), "reduced")).toEqual(["page-fade"]);
    expect(pageTransitionTypes(change("/explore", "/"), "reduced")).toEqual(["page-fade"]);
  });

  it("slides forward and back along the sections when motion is Full", () => {
    expect(pageTransitionTypes(change("/", "/reading"), "full")).toEqual(["page-forward"]);
    expect(pageTransitionTypes(change("/explore", "/side-content"), "full")).toEqual(["page-back"]);
    expect(pageTransitionTypes(change("/explore", "/settings"), "full")).toEqual(["page-forward"]);
  });

  it("fades inside one section when motion is Full", () => {
    expect(pageTransitionTypes(change("/settings", "/account"), "full")).toEqual(["page-fade"]);
    expect(pageTransitionTypes(change("/reading", "/reading/x"), "full")).toEqual(["page-fade"]);
  });
});
