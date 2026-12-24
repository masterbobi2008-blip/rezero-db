// The Side content list (phase 31, D10), on its made-up sample until phase 32 wires it: filters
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

test("the view is remembered, and coming back from a story keeps the place", async ({
  page,
}, info) => {
  const phone = info.project.name === "phone";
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
  // On the phone a tap opens the peek first.
  await (phone ? last.locator("button") : last.locator("a").first()).click();
  if (phone) {
    await page.getByRole("dialog").getByRole("button", { name: "Open story" }).click();
  }
  await expect(page.getByRole("heading", { level: 1, name: "Story" })).toBeVisible();
  await page.goBack();
  await expect(stories.first()).toBeAttached();
  await expect(page).toHaveURL(/status=completed/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before / 2);
});
