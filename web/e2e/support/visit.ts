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
  // Signed out, the app asks "who is this?" and the browser logs the plain 401 it gets (not an app error).
  if (state.signedOut === true) guard.allowConsole(/status of 401/);
  if (state.expects !== undefined) guard.allowConsole(state.expects);
  if (state.offline === true) guard.allowOffline();
  await state.before?.(page);
  await page.goto(state.path);
  // "A heading per page" (WCAG 2.4.6): every page has its level-1 heading.
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 15_000 });
  await state.drawn?.(page);
  await state.open?.(page, phone);
}
