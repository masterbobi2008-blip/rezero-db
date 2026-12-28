// Locations (phase 56), on the made-up data through the API: the way from Characters, one opened
// with where its stories belong, and a merge without roles. Each run adds places of its own.
import type { Locator, Page } from "@playwright/test";
import { notifications } from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

const opened = (page: Page, name: string): Locator =>
  page
    .getByRole("region", { name, exact: true })
    .or(page.getByRole("dialog", { name, exact: true }));

test("the tabs lead there; a place says where its stories belong, and leads to them", async ({
  page,
  guard,
}) => {
  await page.goto("/characters");
  await page
    .getByRole("navigation", { name: "Explore" })
    .getByRole("link", { name: "Locations" })
    .click();
  await expect(page).toHaveURL(/\/locations$/);
  await expect(page).toHaveTitle("Locations · Re:Zero DB");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/^\d+ places seen so far/);
  await guard.scan("Locations");

  const plate = page.locator(".nm-lead").first();
  const name = ((await plate.locator("b").textContent()) ?? "").trim();
  await plate.click();
  await expect(page).toHaveURL(/\/locations\?open=/);
  const one = opened(page, name);
  await one.getByRole("button", { name: /^All \d+$/ }).click();
  await expect(one.getByRole("listitem").first()).toContainText(/After Volume \d/);
  await expect(one).not.toContainText(/Main character|Supporting/);
  await guard.scan("Locations, one open");
  await one.getByRole("link", { name: "See them on Side content" }).click();
  await expect(page).toHaveURL(/\/side-content\?place=/);
  await page.goBack();
  await expect(opened(page, name)).toBeVisible();
});

test("a place is added, and one that is the same merges into it", async ({ page, guard }) => {
  const mine = `Quarry ${String(Date.now())}`;
  const slip = `${mine}x`;
  await page.goto("/locations");
  for (const name of [mine, slip]) {
    await page.getByRole("button", { name: "Tidy up", exact: true }).click();
    await page.getByRole("menuitem", { name: "Add place" }).click();
    const window = page.getByRole("dialog", { name: "Add a place" });
    await window.getByLabel("Name", { exact: true }).fill(name);
    await window.getByRole("button", { name: "Add place" }).click();
    await expect(notifications(page)).toContainText(`${name} added`);
    await expect(opened(page, name)).toContainText("In no side story so far");
    if (name === mine) {
      await opened(page, name).getByRole("button", { name: "Close", exact: true }).click();
      await expect(opened(page, name)).toHaveCount(0);
    }
  }
  await page.getByRole("button", { name: `Tidy up ${slip}`, exact: true }).click();
  await page.getByRole("menuitem", { name: "Merge with another place" }).click();
  await page.getByRole("searchbox", { name: "Which place is it really?" }).fill(mine);
  await page.getByRole("option", { name: mine, exact: true }).click();
  await page.getByRole("button", { name: "Show the merge" }).click();
  await page.getByRole("button", { name: `Merge into ${mine}` }).click();
  await expect(notifications(page)).toContainText(`Merged into ${mine}`);
  await expect(opened(page, mine)).toContainText(`also ${slip}`);
  await guard.scan("Locations, after a merge");
});
