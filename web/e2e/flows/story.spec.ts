// A story's page (phase 33), on its made-up sample: from the list and back, confirming, the
// phone's tabs, and deleting with Undo. Phase 34 moves this to the made-up data through the API.
import { expect, isPhoneLayout, test } from "../support/test.ts";

test("open a story from the list, confirm it, and go back", async ({ page }) => {
  await page.goto("/side-content?status=completed&view=covers");
  await page.locator("[data-story]").first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lantern Keeper");

  await page.getByRole("button", { name: "Confirm entry" }).click();
  await expect(page.locator(".st-confirm")).toHaveCount(0);
  await expect(page.getByText("to confirm")).toHaveCount(0);

  await page.getByRole("button", { name: "Side content", exact: true }).click();
  await expect(page).toHaveURL(/\/side-content\?.*status=completed/);
});

test("the phone's tabs stay in the address", async ({ page }) => {
  await page.goto("/side-content/sample-1");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  test.skip(!isPhoneLayout(page), "the tabs are the phone's and the tablet's");
  await page.getByRole("tab", { name: "Rating" }).click();
  await expect(page).toHaveURL(/tab=rating/);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Rating" })).toHaveAttribute("aria-selected", "true");
});

test("a story with nothing in it can be deleted, with Undo", async ({ page }) => {
  await page.goto("/side-content/sample-1?state=never-read");
  await page.getByRole("button", { name: "Delete story" }).click();
  await expect(page).toHaveURL(/\/side-content$/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("An Alternate Ending");
});
