// Home (phase 29, D10): the picked Home on the API's words, in the shell, in Dark and in Light.
import { homeIsDrawn } from "../support/flows.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";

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
  // This week: seven days, today marked.
  await expect(page.locator("li.hm-weekday")).toHaveCount(7);
  await expect(page.locator('li.hm-weekday[aria-current="date"]')).toHaveCount(1);
  await guard.scan("Home");

  // "165" and the like lead to the Journey stand-in; a spine to its volume's page.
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

test("the section links in the top bar or the Menu reach the stand-in pages", async ({ page }) => {
  await page.goto("/");
  await homeIsDrawn(page);
  // The phone layout has the Menu button (it loads a moment after the page, so it is waited for).
  if (isPhoneLayout(page)) {
    const menu = page.getByRole("button", { name: "Menu" });
    await menu.click();
    await page.getByRole("menuitem", { name: "Reading" }).click();
  } else {
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Reading" })
      .click();
  }
  await expect(page).toHaveURL(/\/reading$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
