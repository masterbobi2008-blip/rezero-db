// The Volumes pages (phase 45), on the made-up data through the API: the way there, the shelf and
// its volume, Back to the overview as it was, moving a story with Undo, and a volume not reached.
import { notifications, openSection } from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

test("Reading leads there; a volume opens under the shelf, and Back finds the arcs as they were", async ({
  page,
  guard,
}) => {
  await page.goto("/settings");
  await (await openSection(page, "Reading")).getByRole("link", { name: "Volumes" }).click();
  await expect(page).toHaveURL(/\/volumes$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/\d+ of \d+ volumes read/);
  const shelf = page.getByRole("navigation", { name: "The shelf" });
  await expect(shelf.getByRole("link", { name: /, next$/ })).toHaveCount(1);
  await guard.scan("Volumes");

  const first = page.getByRole("button", { name: /^Arc 1\b/ });
  await first.click();
  await expect(first).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("link", { name: /^Volume 1 Finished/ }).click();
  await expect(page).toHaveURL(/\/volumes\/1$/);
  await expect(page.getByRole("heading", { level: 1, name: "Volume 1" })).toBeVisible();
  await expect(page).toHaveTitle("Volume 1 · Re:Zero DB");
  await expect(shelf.getByRole("link", { name: "Volume 1, finished" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await guard.scan("Volume 1");

  await page.getByRole("button", { name: "Volume 2", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Volume 2" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/volumes$/);
  await expect(first).toHaveAttribute("aria-expanded", "true");
});

test("a story moves to another volume, and Undo puts it back", async ({ page }) => {
  await page.goto("/volumes/6");
  await expect(page.getByRole("heading", { level: 2, name: "After Volume 6" })).toBeVisible();
  const items = page.locator(".vl-time > li");
  const before = await items.count();
  const story = page
    .locator('.vl-time > li[data-kind="finished"]')
    .filter({ has: page.locator("a") });
  const name = (await story.first().locator(".vl-item-name").textContent()) ?? "";
  await page.getByRole("button", { name: `More for ${name}` }).click();
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await page.getByRole("button", { name: "After Volume 5", exact: true }).click();
  await expect(notifications(page)).toContainText("Moved after Volume 5");
  await expect(items).toHaveCount(before - 1);
  await notifications(page).getByRole("button", { name: "Undo" }).click();
  await expect(notifications(page)).toContainText("Put back");
  await expect(items).toHaveCount(before);
  await expect(page.getByRole("button", { name: `More for ${name}` })).toBeVisible();
});

test("a volume not reached says only its number, and one that isn't there is not found", async ({
  page,
  guard,
}) => {
  await page.goto("/volumes/19");
  await expect(page.getByRole("heading", { level: 1, name: "Volume 19" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
  await guard.scan("A volume not reached");
  // Asking for a volume that isn't there is a 404, which the browser writes in the console.
  guard.allowConsole(/status of 404/);
  await page.goto("/volumes/31");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
});
