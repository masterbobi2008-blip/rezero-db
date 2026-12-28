// Characters (phase 54), on the made-up data through the API: the way there, one opened with its
// stories, the search, and everything that tidies up. Each run adds names of its own, so runs that
// share the database never meet.
import type { Locator, Page } from "@playwright/test";
import { notifications, openSection } from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

/** The opened one: the panel on a wide screen, the sheet on the phone. */
const opened = (page: Page, name: string): Locator =>
  page
    .getByRole("region", { name, exact: true })
    .or(page.getByRole("dialog", { name, exact: true }));

async function menu(page: Page, button: string, item: string): Promise<void> {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

async function add(page: Page, name: string): Promise<void> {
  await menu(page, "Tidy up", "Add character");
  const window = page.getByRole("dialog", { name: "Add a character" });
  await window.getByLabel("Name", { exact: true }).fill(name);
  await window.getByRole("button", { name: "Add character" }).click();
  await expect(notifications(page)).toContainText(`${name} added`);
  await expect(opened(page, name)).toBeVisible();
}

const close = async (page: Page, name: string) => {
  await opened(page, name).getByRole("button", { name: "Close", exact: true }).click();
  await expect(opened(page, name)).toHaveCount(0);
};

test("Explore leads there; a plate opens its stories, and Back closes it", async ({
  page,
  guard,
}) => {
  await page.goto("/settings");
  await (await openSection(page, "Explore")).getByRole("link", { name: "Characters" }).click();
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page).toHaveTitle("Characters · Re:Zero DB");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/^\d+ characters met so far/);
  await guard.scan("Characters");

  const plate = page.locator(".nm-lead").first();
  const name = (await plate.locator("b").textContent()) ?? "";
  await plate.click();
  await expect(page).toHaveURL(/\/characters\?open=/);
  await expect(page).toHaveTitle("Characters · Re:Zero DB");
  const one = opened(page, name);
  await one.getByRole("button", { name: /^All \d+$/ }).click();
  await expect(page).toHaveURL(/stories=all/);
  await expect(one.getByRole("listitem").first()).toBeVisible();
  await guard.scan("Characters, one open");
  await page.goBack();
  await expect(one).toHaveCount(0);
});

test("the search and the order live in the address", async ({ page, guard }) => {
  await page.goto("/characters");
  const name = (await page.locator(".nm-lead b").first().textContent()) ?? "";
  await page.getByRole("searchbox", { name: "Search characters" }).fill(name.toUpperCase());
  await expect(page).toHaveURL(/\?q=/);
  await expect(page.getByRole("heading", { level: 2 }).first()).toContainText(/^\d+ characters?/);
  await expect(page.locator(".nm-lead")).toHaveCount(0);
  await page.getByRole("searchbox").fill("zzzz");
  await expect(page.getByRole("heading", { name: "No characters match" })).toBeVisible();
  await page.getByRole("button", { name: "Clear the search" }).click();
  await page
    .getByRole("button", { name: /^Sorted by/ })
    .first()
    .click();
  await page.getByRole("menuitemradio", { name: "Name" }).click();
  await expect(page).toHaveURL(/\?sort=name$/);
  await expect(page.getByRole("heading", { name: "Everyone else" })).toBeVisible();
  await guard.scan("Characters, by name");
});

test("a name is added, renamed, merged, hidden and shown again", async ({ page, guard }) => {
  // The refused name below: the browser logs its plain 409.
  guard.allowConsole(/status of 409/);
  const mine = `Quenby ${String(Date.now())}`;
  await page.goto("/characters");
  await add(page, mine);
  await expect(opened(page, mine)).toContainText("In no side story so far");

  await menu(page, `Tidy up ${mine}`, "Other names");
  await page.getByRole("textbox", { name: "Other names" }).fill(`Q${mine}, Old ${mine}`);
  await page.getByRole("button", { name: "Save names" }).click();
  await expect(notifications(page)).toContainText("Other names saved");
  await expect(opened(page, mine)).toContainText(`also Q${mine}, Old ${mine}`);
  await close(page, mine);

  // The same name again is refused; a slip of it is added, and turns out to be the same one.
  await menu(page, "Tidy up", "Add character");
  const window = page.getByRole("dialog", { name: "Add a character" });
  await window.getByLabel("Name", { exact: true }).fill(mine.toLowerCase());
  await window.getByRole("button", { name: "Add character" }).click();
  await expect(window).toContainText(`You already have ${mine}.`);
  await window.getByRole("button", { name: "Cancel" }).click();
  const slip = `${mine}x`;
  await add(page, slip);
  await menu(page, `Tidy up ${slip}`, "Rename");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(mine);
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("dialog", { name: "Merge the two?" })).toContainText(
    "This can’t be undone.",
  );
  await page.getByRole("button", { name: `Merge into ${mine}` }).click();
  await expect(notifications(page)).toContainText(`Merged into ${mine}`);
  await expect(opened(page, mine)).toContainText(slip);
  await guard.scan("Characters, after a merge");

  await menu(page, `Tidy up ${mine}`, "Hide");
  await expect(notifications(page)).toContainText(`${mine} hidden`);
  await expect(page.getByRole("button", { name: new RegExp(`^${mine},`) })).toHaveCount(0);
  await notifications(page).getByRole("button", { name: "Undo" }).click();
  await expect(notifications(page)).toContainText(`${mine} is back`);
  await expect(page.getByRole("button", { name: new RegExp(`^${mine},`) })).toBeVisible();
});
