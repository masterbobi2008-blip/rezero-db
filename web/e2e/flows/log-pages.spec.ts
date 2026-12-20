// The RECORDED RUN of the log-pages flow (ROADMAP phase 30, "you check: a recorded run of the log-pages
// flow"): Home, Log reading, pick Volume 7, set the pages, Save, and Home moves by exactly them. It is
// recorded as a video and a trace on every run, at laptop and at phone size; CI keeps both in the
// "browser-report" artifact (14 days). The trace viewer is inside the report (docs/runbook.md).
import {
  homeIsDrawn,
  logPage,
  notifications,
  pagesTodayOnHome,
  typePages,
} from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

test.use({ video: "on", trace: "on" });

test("log pages: Home, Log reading, pick Volume 7, set the pages, Save, and Home moves by exactly them", async ({
  page,
  guard,
}) => {
  await page.goto("/");
  await homeIsDrawn(page);
  const before = await pagesTodayOnHome(page);

  // Home's pill opens Log reading, which remembers where to go back to.
  await page.getByRole("link", { name: "Log reading", exact: true }).click();
  const { from, to, save, panel } = logPage(page);
  await expect(panel).toBeVisible();
  await guard.scan("Log reading (opened from Home)");

  // Change the item: search, pick Volume 7 (reached, long: a few pages never finish it).
  await page.getByRole("button", { name: "Change" }).click();
  await page.getByLabel("Search volumes and stories").fill("Volume 7");
  await page.getByRole("option", { name: /^Volume 7/ }).click();
  await expect(page.getByRole("heading", { name: "Volume 7", level: 2 })).toBeVisible();
  await expect(from).not.toHaveValue("");
  const first = Number(await from.inputValue());

  // Three pages, by typing; the server's live line says so.
  await typePages(page, first, 3);
  await expect(save).toHaveText("Save session");

  // The thread is a slider: the arrow keys move "Pages to" by one page, and back.
  const thread = page.getByRole("slider", { name: /Pages to, on the thread/ });
  await thread.focus();
  await page.keyboard.press("ArrowRight");
  await expect(to).toHaveValue(String(first + 3));
  await expect(panel).toContainText("4 pages read");
  await page.keyboard.press("ArrowLeft");
  await expect(to).toHaveValue(String(first + 2));
  await expect(panel).toContainText("3 pages read");
  await guard.scan("Log reading (pages typed)");

  // Save: back to Home with a message, and Home's numbers moved by exactly these pages.
  await save.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(notifications(page)).toContainText(/\S/);
  await homeIsDrawn(page);
  await expect.poll(() => pagesTodayOnHome(page)).toBe(before + 3);
  await expect(page.getByRole("region", { name: "This week" })).toContainText(
    `${String(before + 3)} pages today`,
  );
  await guard.scan("Home after a save");
});
