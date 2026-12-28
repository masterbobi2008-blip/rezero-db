// Camps (phase 58), on the made-up data through the API: the way there, every story on one shelf,
// one opened, and its stories on Side content.
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/test.ts";

const opened = (page: Page, name: string): Locator =>
  page
    .getByRole("region", { name, exact: true })
    .or(page.getByRole("dialog", { name, exact: true }));

test("every story stands on one shelf; a camp opens, and leads to its stories", async ({
  page,
  guard,
}) => {
  await page.goto("/locations");
  await page
    .getByRole("navigation", { name: "Explore" })
    .getByRole("link", { name: "Camps" })
    .click();
  await expect(page).toHaveURL(/\/camps$/);
  await expect(page).toHaveTitle("Camps · Re:Zero DB");
  const line = page.getByText(/^\d+ stories, /);
  await expect(line).toBeVisible();
  // The shelves add up to the number under the title.
  const count = Number(/^\d+/.exec((await line.textContent()) ?? "")?.[0]);
  await expect(page.locator("[data-story]")).toHaveCount(count);
  await guard.scan("Camps");

  // The first shelf with a story, by its spoken name: "Name, 3 stories, 2 to read".
  const shelf = page.locator("button.cm-shelf").first();
  const name = ((await shelf.locator("b").textContent()) ?? "").trim();
  await expect(shelf).toHaveAccessibleName(
    new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, \\d+ (story|stories), `),
  );
  await shelf.click();
  await expect(page).toHaveURL(/\/camps\?open=/);
  const one = opened(page, name);
  await one.getByRole("button", { name: /^All \d+$/ }).click();
  const stories = await one.getByRole("listitem").count();
  expect(stories).toBeGreaterThan(0);
  await guard.scan("Camps, one open");
  await one.getByRole("link", { name: "See them on Side content" }).click();
  await expect(page).toHaveURL(/\/side-content\?camp=/);
  await page.goBack();
  await expect(opened(page, name)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(opened(page, name)).toHaveCount(0);
  await expect(page).toHaveURL(/\/camps$/);
});
