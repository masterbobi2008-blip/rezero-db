// The Daily Log (phases 27 and 28, D10): a logged day lights the calendar, "Show this day in the
// diary" moves the focus to it, a session is deleted with Undo, taken from "Recently deleted", and
// edited; every number follows. Checks are relative: the tests share one database.
import { checkAccessibility } from "../support/a11y.ts";
import {
  dailyLogIsDrawn,
  logPages,
  notifications,
  totalPagesOnDailyLog,
} from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

test("a session shows on the calendar and in the diary; delete has Undo; Recently deleted restores", async ({
  page,
  guard,
}, info) => {
  const { from, to } = await logPages(page, 2);
  const range = `p. ${String(from)}–${String(to)}`;

  await page.goto("/daily-log");
  await dailyLogIsDrawn(page);
  const total = await totalPagesOnDailyLog(page);

  // Today's light opens the day; "Show this day in the diary" moves the focus to its heading.
  await page.locator("button.dl-cell[data-today]").click();
  const day = page.getByRole("dialog");
  await expect(day).toContainText(/pages?/);
  await day.getByRole("button", { name: "Show this day in the diary" }).click();
  await expect(page.locator("h3.dl-day-head").first()).toBeFocused();
  const row = page.locator("button.dl-row", { hasText: range });
  await expect(row).toHaveCount(1);
  await guard.scan("Daily Log, a day shown in the diary");

  // Delete with Undo: the numbers drop at once, and come back with Undo.
  await row.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete session" }).click();
  await expect(notifications(page)).toContainText("Session deleted");
  await expect.poll(() => totalPagesOnDailyLog(page)).toBe(total - 2);
  await expect(row).toHaveCount(0);
  await notifications(page).getByRole("button", { name: "Undo" }).click();
  await expect(notifications(page)).toContainText("Session restored");
  await expect.poll(() => totalPagesOnDailyLog(page)).toBe(total);
  await expect(row).toHaveCount(1);

  // Delete again and take it back from "Recently deleted".
  await row.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete session" }).click();
  await expect.poll(() => totalPagesOnDailyLog(page)).toBe(total - 2);
  await page.getByRole("button", { name: /^Recently deleted/ }).click();
  await expect(page.getByRole("heading", { name: "Recently deleted", level: 3 })).toBeVisible();
  await checkAccessibility(
    page,
    `Daily Log, Recently deleted open (${info.project.name})`,
    info.project.name,
  );
  await page.getByRole("button", { name: new RegExp(`^Restore .*${range}`) }).click();
  await expect(notifications(page)).toContainText("Session restored");
  await expect.poll(() => totalPagesOnDailyLog(page)).toBe(total);
  await expect(row).toHaveCount(1);
  await guard.scan("Daily Log, after a restore");
});

test("a session can be edited, and deleted from its edit page with Undo in the Daily Log", async ({
  page,
  guard,
}, info) => {
  // After the delete the edit page asks for its session once more and gets the plain “not found” the app
  // handles; the browser writes that 404 in the console, which is not an error of the app.
  guard.allowConsole(/status of 404/);
  const { from, to } = await logPages(page, 2);
  const range = `p. ${String(from)}–${String(to)}`;

  await page.goto("/daily-log");
  await dailyLogIsDrawn(page);
  const total = await totalPagesOnDailyLog(page);
  await page.locator("button.dl-cell[data-today]").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Show this day in the diary" })
    .click();
  await page.locator("button.dl-row", { hasText: range }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Edit session" }).click();

  // The edit page: its heading, and Delete session is here too.
  await expect(page).toHaveURL(/\/log\/[0-9a-f-]+\/edit/);
  await expect(page.getByRole("heading", { name: "Edit session", level: 1 })).toBeVisible();
  await checkAccessibility(page, `Edit session (${info.project.name})`, info.project.name);

  // Delete works at once and takes you to the Daily Log, with the same Undo.
  await page.getByRole("button", { name: "Delete session" }).click();
  await expect(page).toHaveURL(/\/daily-log/);
  await expect(notifications(page)).toContainText("Session deleted");
  await dailyLogIsDrawn(page);
  await expect.poll(() => totalPagesOnDailyLog(page)).toBe(total - 2);
  await notifications(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => totalPagesOnDailyLog(page)).toBe(total);
});
