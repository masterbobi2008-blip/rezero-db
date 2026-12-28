import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// PHONE-3 (phase 20): in the installed app the page runs edge to edge, so the camera
// cut-out, the notch and the gesture bar must never cover the top bar, the bottom bar,
// the Log button or the snackbar. These read the source: a browser can't be asked for a
// safe area in a test, so the rule is that each fixed or sticky piece names its inset.

const src = `${import.meta.dirname}/..`;
const read = (path: string) => readFileSync(`${src}/${path}`, "utf8");

describe("safe areas", () => {
  it("adds the top and bottom insets to the room the bars take (scroll padding keeps focus clear)", () => {
    const styles = read("styles.css");
    expect(styles).toMatch(/--shell-top: calc\(3\.5rem \+ env\(safe-area-inset-top, 0px\)\)/);
    expect(styles).toMatch(/--shell-bottom: calc\(6\.5rem \+ env\(safe-area-inset-bottom, 0px\)\)/);
  });

  it("keeps the top bar below the cut-out and clear of it in landscape", () => {
    const shell = read("shell/AppShell.tsx");
    const header = /<header[\s\S]*?>/.exec(shell)?.[0] ?? "";
    for (const inset of ["top", "right", "left"]) {
      expect(header, inset).toContain(`env(safe-area-inset-${inset}`);
    }
  });

  it("keeps the page's text off the cut-out and leaves room under it for the bar and the gesture bar", () => {
    const shell = read("shell/AppShell.tsx");
    const main = /<main[\s\S]*?>/.exec(shell)?.[0] ?? "";
    for (const inset of ["right", "bottom", "left"]) {
      expect(main, inset).toContain(`env(safe-area-inset-${inset}`);
    }
  });

  it("keeps the bottom bar above the gesture bar and clear of the cut-out", () => {
    const bar = read("shell/BottomBar.tsx");
    for (const inset of ["right", "bottom", "left"]) {
      expect(bar, inset).toContain(`env(safe-area-inset-${inset}`);
    }
  });

  it("keeps the floating Log button above the gesture bar and clear of the cut-out", () => {
    const button = read("shell/LogButton.tsx");
    expect(button).toContain("bottom-[calc(1.5rem+env(safe-area-inset-bottom");
    expect(button).toContain("right-[max(1rem,env(safe-area-inset-right");
  });

  it("keeps the snackbar above the gesture bar, on a phone above the Log button too", () => {
    const snackbar = read("components/Snackbar.tsx");
    expect(snackbar).toContain("bottom-[calc(2rem+env(safe-area-inset-bottom");
    expect(snackbar).toContain("max-[700px]:bottom-[calc(6rem+env(safe-area-inset-bottom");
    expect(snackbar).toContain("env(safe-area-inset-left");
    expect(snackbar).toContain("env(safe-area-inset-right");
  });

  it("keeps Log reading's Save bar above the gesture bar and clear of the cut-out, and its sheets too", () => {
    // Phase 24: in the installed app the Save bar takes the bottom bar's place.
    const css = read("pages/log/log.css");
    const bar = /\.lg-savebar \{\s*position: fixed[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
    for (const inset of ["right", "bottom", "left"]) {
      expect(bar, inset).toContain(`env(safe-area-inset-${inset}`);
    }
    const sheet = /\.lg-sheet \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
    expect(sheet).toContain("env(safe-area-inset-bottom");
    const page = /\.lg-installed \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
    expect(page).toContain("env(safe-area-inset-top");
  });

  it("keeps the Reading Queue's move buttons above the gesture bar", () => {
    // Phase 43: while something is moved, its buttons take the bottom bar's place.
    const foot = /\.rq-foot \{[\s\S]*?\n\}/.exec(read("pages/queue/queue.css"))?.[0] ?? "";
    expect(foot).toContain("position: fixed");
    expect(foot).toContain("env(safe-area-inset-bottom");
  });

  it("keeps the sections' sheet above the gesture bar, and the tabs below the cut-out", () => {
    // Phase 52.1: over the bottom bar the bar's own room counts; in a browser tab the sheet's.
    const css = read("shell/section-menu.css");
    const foot = /\.sm-sheet\[data-foot\] \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
    expect(foot).toContain("env(safe-area-inset-bottom");
    const sheet = /\.sm-sheet \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
    for (const inset of ["right", "left"]) {
      expect(sheet, inset).toContain(`env(safe-area-inset-${inset}`);
    }
    expect(read("shell/section-tabs.css")).toMatch(
      /\.sl-installed \.section-tabs \{\s*padding-top: max\(40px, calc\(env\(safe-area-inset-top/,
    );
  });

  it("keeps the skip link below the cut-out when it shows", () => {
    expect(read("shell/SkipLink.tsx")).toContain("focus:top-[calc(0.5rem+env(safe-area-inset-top");
  });
});
