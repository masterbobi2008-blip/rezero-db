// Reflow and zoom (phase 30, A11Y-5, WCAG 1.4.10): every page and open state at 320 CSS pixels wide
// (project "reflow-320") and at a laptop window at 200 % zoom, 640 x 400 CSS pixels (project
// "zoom-200"). No sideways scroll, no clipped text, and the keyboard's focus is always on screen,
// not under a sticky bar or the Log button, and shows. Hidden values are searched here too.
import type { Page } from "@playwright/test";
import { appliesHere, pageStates, type PageState } from "../support/pages.ts";
import { findReflowProblems, walkFocus } from "../support/reflow.ts";
import { expect, test, type Guard } from "../support/test.ts";
import { visit } from "../support/visit.ts";

/**
 * Known findings (the first run of this suite): a state that is known not to reflow yet. Each entry
 * names the state, the project and the start of the problem line, and WHY. A fixed one fails the test
 * ("no longer happens"), so it is removed here. The fix is a decision for its own chat.
 */
const known: readonly {
  state: string;
  project: string;
  /** "reflow" (the page’s lines) or "focus" (the Tab walk’s lines). */
  where: "reflow" | "focus";
  /** What the line contains. */
  problem: string;
  reason: string;
}[] = [
  {
    state: "Daily Log",
    project: "reflow-320",
    where: "reflow",
    problem: "text clipped in: div.lg-page.dl-page",
    reason:
      "At 320 px the calendar is wider than the screen: its weekday letters end about 20 to 45 px past the right edge and the page clips them (no sideways scroll, so the letters and the last column are lost).",
  },
  {
    state: "Daily Log, a day open",
    project: "reflow-320",
    where: "reflow",
    problem: "text clipped in: div.lg-page.dl-page",
    reason: "The same calendar, behind the open day.",
  },
  {
    state: "Daily Log, a session open",
    project: "reflow-320",
    where: "reflow",
    problem: "text clipped in: div.lg-page.dl-page",
    reason: "The same calendar, behind the open session.",
  },
  {
    state: "Daily Log, an info icon's bubble",
    project: "reflow-320",
    where: "reflow",
    problem: "text clipped in: div.lg-page.dl-page",
    reason: "The same calendar, behind the open bubble (phase 66).",
  },
  {
    state: "Daily Log, a day open",
    project: "reflow-320",
    where: "focus",
    problem: "“Close the day”",
    reason:
      "At 320 px the open day is a sheet that scrolls; Tab goes to its Close button, which has scrolled out of sight at the top, so the focus lands on a button nobody can see (WCAG 2.4.7 and 2.4.11).",
  },
  {
    state: "Daily Log, a day open",
    project: "zoom-200",
    where: "focus",
    problem: "“Close the day”",
    reason:
      "The same sheet at 200 % zoom (640 × 400): its Close button is out of sight when Tab reaches it.",
  },
];

/** Takes the known findings of this state out of `lines`, and fails when one no longer happens. */
function withoutKnown(
  lines: string[],
  where: "reflow" | "focus",
  state: PageState,
  project: string,
): string[] {
  let rest = lines;
  for (const k of known.filter(
    (e) => e.where === where && e.state === state.name && e.project === project,
  )) {
    const matching = rest.filter((line) => line.includes(k.problem));
    expect(
      matching.length,
      `"${k.problem}" no longer happens on ${state.name}: remove it from the known findings`,
    ).toBeGreaterThan(0);
    rest = rest.filter((line) => !line.includes(k.problem));
    test.info().annotations.push({
      type: "known-finding",
      description: `${state.name} (${project}): ${k.reason}`,
    });
  }
  return rest;
}

async function check(page: Page, guard: Guard, state: PageState): Promise<void> {
  // Both sizes are narrower than 700 px: the phone layout (the Menu button, sheets).
  test.skip(!appliesHere(state, true), "this state is not in the phone layout");
  await visit(page, guard, state, true);
  const project = test.info().project.name;
  const found = withoutKnown(await findReflowProblems(page), "reflow", state, project);
  expect.soft(found, `${state.name} must reflow`).toEqual([]);
  const walked = withoutKnown(await walkFocus(page), "focus", state, project);
  expect.soft(walked, `${state.name}: the keyboard’s focus`).toEqual([]);
  await guard.scan(state.name);
}

for (const state of pageStates.filter((s) => s.signedOut !== true)) {
  test(`${state.name}: reflows, and the focus is never hidden`, async ({ page, guard }) => {
    await check(page, guard, state);
  });
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const state of pageStates.filter((s) => s.signedOut === true)) {
    test(`${state.name}: reflows, and the focus is never hidden`, async ({ page, guard }) => {
      await check(page, guard, state);
    });
  }
});
