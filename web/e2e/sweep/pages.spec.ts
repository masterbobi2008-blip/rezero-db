// The accessibility and hidden-value sweep (phase 30, TEST-3, D12 S2): every page and open state, at
// laptop and at phone size, in Dark and in Light. Each is scanned by axe against WCAG 2.2 AA (any
// violation fails) and searched for hidden values' markers in what it shows and what the device keeps.
// A new page adds its lines to support/pages.ts and is swept from then on.
import type { Page } from "@playwright/test";
import { checkAccessibility, staleExceptions } from "../support/a11y.ts";
import { appliesHere, pageStates, type PageState } from "../support/pages.ts";
import { expect, isPhoneLayout, test, type Guard } from "../support/test.ts";
import { visit } from "../support/visit.ts";

async function sweep(page: Page, guard: Guard, state: PageState, project: string): Promise<void> {
  const phone = isPhoneLayout(page);
  test.skip(!appliesHere(state, phone), "this state is not in this layout");
  await visit(page, guard, state, phone);
  for (const scheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await checkAccessibility(page, `${state.name} (${scheme}, ${project})`, project);
  }
  await guard.scan(state.name);
}

const title = (state: PageState) =>
  `${state.name}: accessible (WCAG 2.2 AA) in Dark and Light, no hidden value`;

for (const state of pageStates.filter((s) => s.signedOut !== true)) {
  test(title(state), async ({ page, guard }, info) => {
    await sweep(page, guard, state, info.project.name);
  });
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const state of pageStates.filter((s) => s.signedOut === true)) {
    test(title(state), async ({ page, guard }, info) => {
      await sweep(page, guard, state, info.project.name);
    });
  }
});

// eslint-disable-next-line no-empty-pattern -- Playwright reads the first argument's destructuring
test("every recorded accessibility exception still matches something", ({}, info) => {
  expect(
    staleExceptions(info.project.name),
    "Remove these from support/a11y-exceptions.ts",
  ).toEqual([]);
});
