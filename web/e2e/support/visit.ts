// Opens one of the sweeps' states the way a person would (the address, then clicks), and waits until
// it is drawn. The accessibility, hidden-value and reflow sweeps all start here.
import { expect, type Page } from "@playwright/test";
import type { Guard } from "./test.ts";
import { pretendInstalled, type PageState } from "./pages.ts";

export async function visit(
  page: Page,
  guard: Guard,
  state: PageState,
  phone: boolean,
): Promise<void> {
  if (state.installed === true) await pretendInstalled(page);
  if (state.crash === true) guard.allowCrash();
  await page.goto(state.path);
  // "A heading per page" (WCAG 2.4.6): every page has its level-1 heading.
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 15_000 });
  await state.drawn?.(page);
  await state.open?.(page, phone);
}
