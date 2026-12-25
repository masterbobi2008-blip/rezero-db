// The Side content list (phases 31 and 32), on the made-up data through the API: filters
// live in the address and Back undoes them, a sort runs from the header (the phone: from its
// sheet), the view is remembered on the device, and coming back from a story keeps the place.
import { expect, test } from "../support/test.ts";

test("filters and sort live in the address, and Back undoes them", async ({ page }, info) => {
  const phone = info.project.name === "phone";
  await page.goto("/side-content");
  const stories = page.locator("[data-story]");
  await expect(stories.first()).toBeVisible();
  const all = await stories.count();

  const completed = page
    .getByRole("group", { name: "Status" })
    .getByRole("button", { name: /Completed/ });
  await completed.click();
  await expect(page).toHaveURL(/status=completed/);
  await expect(completed).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => stories.count()).toBeLessThan(all);
  await page.goBack();
  await expect(completed).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => stories.count()).toBe(all);

  if (phone) {
    await page.getByRole("button", { name: "Sort", exact: true }).click();
    await page.getByRole("dialog").getByText("Name", { exact: true }).click();
  } else {
    await page.getByRole("button", { name: "Sort by Name" }).click();
    await expect(page.getByRole("columnheader", { name: /Name/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  }
  await expect(page).toHaveURL(/sort=name-asc/);
});

test("the view is remembered, and coming back from a story keeps the place", async ({ page }) => {
  await page.goto("/side-content?status=completed");
  const stories = page.locator("[data-story]");
  await expect(stories.first()).toBeVisible();
  await page.getByRole("button", { name: "Covers" }).click();
  await expect(page).toHaveURL(/view=covers/);
  await page.goto("/side-content?status=completed");
  await expect(page).toHaveURL(/view=covers/);

  const last = stories.last();
  await last.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  // In the covers grid a card is a link to its story, on the phone too.
  await last.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lantern Keeper");
  await page.goBack();
  await expect(stories.first()).toBeAttached();
  await expect(page).toHaveURL(/status=completed/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before / 2);
});

test("search ignores word order, and a picked character filters the list", async ({ page }) => {
  await page.goto("/side-content");
  const stories = page.locator("[data-story]");
  await expect(stories.first()).toBeVisible();
  const showing = page.locator(".sl-showing p");
  await expect(showing).toContainText("scores use rubric");
  const all = await stories.count();

  // A title from the list itself, its words turned round.
  const link = await stories.first().locator(".sl-title").first().textContent();
  const words = (link ?? "").split(" ").reverse().join(" ");
  await page.goto(`/side-content?q=${encodeURIComponent(words)}`);
  await expect(stories.first()).toBeVisible();
  await expect.poll(() => stories.count()).toBeLessThan(all);

  await page.goto("/side-content");
  await page.getByRole("button", { name: /More filters/ }).click();
  const box = page.getByRole("searchbox", { name: "Character" });
  await box.click();
  await expect(box).toBeFocused();
  await box.pressSequentially("a");
  await page.getByRole("option").first().click();
  await expect(page).toHaveURL(/character=/);
  await expect(box).toHaveValue("");
});

test("Log reading from the story sheet opens on that story", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "the sheet is the phone's");
  await page.goto("/side-content?status=upcoming");
  await page.locator("[data-story] button").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Log reading" }).click();
  await expect(page).toHaveURL(/\/log\?story=/);
});
