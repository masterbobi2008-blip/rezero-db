// Journey (phase 49), on the made-up data through the API: the way there, the picture, an arc
// opened and Back, and the picture as a table.
import { expect, test } from "../support/test.ts";

test("Reading leads there; an arc opens under the picture, and Back brings his own back", async ({
  page,
  guard,
}) => {
  await page.goto("/reading");
  await page.getByRole("link", { name: "Journey" }).click();
  await expect(page).toHaveURL(/\/journey$/);
  await expect(page).toHaveTitle("Journey · Re:Zero DB");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Day \d+ of your journey/);
  const arcs = page.getByRole("list", { name: "Your arcs" });
  const own = arcs.getByRole("button", { name: /so far$/ });
  await expect(own).toHaveAttribute("aria-current", "true");
  // The picture is drawn: days of volumes and of side stories, and spines.
  await expect(arcs.locator(".jn-tall").first()).toBeAttached();
  await expect(arcs.locator(".jn-half").first()).toBeAttached();
  await expect(arcs.locator(".jn-spine").first()).toBeAttached();
  await guard.scan("Journey");

  await arcs.getByRole("button", { name: /^Arc 1, \d+ days$/ }).click();
  await expect(page).toHaveURL(/\/journey\?open=arc-1$/);
  await expect(page.getByRole("heading", { level: 2, name: "Arc 1", exact: true })).toBeVisible();
  await guard.scan("Journey, another arc");
  await page.goBack();
  await expect(page).toHaveURL(/\/journey$/);
  await expect(own).toHaveAttribute("aria-current", "true");
});

test("Everything in numbers holds the picture as a table, and its arcs open", async ({
  page,
  guard,
}) => {
  await page.goto("/journey");
  const fold = page.getByRole("button", { name: "Everything in numbers" });
  await fold.click();
  const table = page.getByRole("table", { name: /^Every volume and every stretch/ });
  await expect(table.getByRole("rowheader", { name: /^Volume 6/ })).toBeVisible();
  // A spine for each volume begun: the picture and its table hold the same ones, however many.
  await expect(page.getByRole("list", { name: "Your arcs" }).locator(".jn-spine")).toHaveCount(
    await table.getByRole("rowheader", { name: /^Volume \d+/ }).count(),
  );
  await guard.scan("Journey's table");
  await table.getByRole("button", { name: "Arc 2" }).click();
  await expect(page).toHaveURL(/open=arc-2$/);
  await expect(page.getByRole("heading", { level: 2, name: "Arc 2", exact: true })).toBeVisible();
});
