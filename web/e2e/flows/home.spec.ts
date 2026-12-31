// Home (phase 29, D10): the picked Home on the API's words, in the shell, in Dark and in Light.
import { homeIsDrawn, openSection } from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

test("Home draws every part from the API's words, and its links lead somewhere", async ({
  page,
  guard,
}) => {
  await page.goto("/");
  await homeIsDrawn(page);
  await expect(page.getByRole("region", { name: "Your shelf" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Up next" })).toBeVisible();
  // The day number is a heading with a link (the words are for a screen reader too).
  const day = page.getByRole("heading", { level: 1 }).getByRole("link");
  await expect(day).toHaveAccessibleName(/days? into your journey/);
  // The shelf is one row on its plank, whatever fits, and the newest volume is always on it.
  const spines = page.locator(".hm-shelf > li:visible");
  const feet = await spines.evaluateAll((all) =>
    all.map((li) => li.getBoundingClientRect().bottom),
  );
  expect(feet.length).toBeGreaterThan(3);
  for (const foot of feet) expect(foot).toBeCloseTo(feet[0] ?? 0, 0);
  const over = await page
    .locator(".hm-shelf")
    .evaluate((shelf) => shelf.scrollWidth - shelf.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  // This week: seven days, today marked.
  await expect(page.locator("li.hm-weekday")).toHaveCount(7);
  await expect(page.locator('li.hm-weekday[aria-current="date"]')).toHaveCount(1);
  await guard.scan("Home");

  // "165" and the like lead to Journey; a spine to its volume's page.
  await day.click();
  await expect(page).toHaveURL(/\/journey$/);
  await page.goBack();
  await homeIsDrawn(page);
  await page.getByRole("region", { name: "Your shelf" }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/volumes\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Volume \d+$/);
});

test("Home follows the device's appearance, and ?scene= still picks a painting", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await homeIsDrawn(page);
  // The page's ground colour is a token on the root (the body itself is see-through).
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ground"));
  const dark = await ground();
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(ground).not.toBe(dark);

  await page.goto("/?scene=winter-night");
  await homeIsDrawn(page);
  await expect(page.locator("html")).toHaveAttribute("data-scene", "winter-night");
});

test("the menus of Reading and Explore lead to their pages", async ({ page }) => {
  await page.goto("/");
  await homeIsDrawn(page);
  const reading = await openSection(page, "Reading");
  await reading.getByRole("link", { name: "Reading Queue" }).click();
  await expect(page).toHaveURL(/\/queue$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await openSection(page, "Explore");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("list", { name: "Explore", exact: true })).toHaveCount(0);
});
