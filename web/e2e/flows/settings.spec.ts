// Settings (phases 39 and 68), on the made-up data: what the account keeps reaches the server and
// the other pages, what a device keeps stays on it, and the log. Every change is put back.
import type { Page } from "@playwright/test";
import * as made from "../../src/pages/settings/fixture.ts";
import { expect, test } from "../support/test.ts";

/** Waits for the server's yes to one saved setting. */
const saves = (page: Page) =>
  page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/settings") && r.request().method() === "PATCH" && r.ok(),
  );

const choice = (page: Page, group: string, name: string) =>
  page.getByRole("radiogroup", { name: group }).getByText(name, { exact: true });

test("Show all covers asks first, is saved on the server, and off again", async ({ page }) => {
  await page.goto("/settings/covers");
  const toggle = page.getByRole("switch", { name: "Show all covers" });
  await expect(toggle).toBeEnabled();
  await expect(toggle).not.toBeChecked();
  // The switch's own input is hidden under its drawing, so the drawing is pressed.
  const press = () => page.locator(".se-switch").click();
  try {
    await press();
    const asked = page.getByRole("dialog", { name: "Show all covers?" });
    await asked.getByRole("button", { name: "Keep them hidden" }).click();
    await expect(asked).toHaveCount(0);
    await expect(toggle).not.toBeChecked();
    await press();
    const saved = saves(page);
    await asked.getByRole("button", { name: "Show all covers" }).click();
    await saved;
    await expect(toggle).toBeChecked();
    await page.reload();
    await expect(toggle).toBeChecked();
    // No title or name comes with it: the guard searches everything the page was sent.
    await page.goto("/side-content?view=covers");
    await expect(page.locator("[data-story]").first()).toBeVisible();
  } finally {
    await page.goto("/settings/covers");
    await expect(toggle).toBeEnabled();
    if (await toggle.isChecked()) {
      const saved = saves(page);
      await press();
      await saved;
    }
  }
  await expect(toggle).not.toBeChecked();
});

test("the row density is the same setting as the list's own button", async ({ page }) => {
  await page.goto("/settings/display");
  const compact = page.getByRole("radio", { name: "Compact" });
  await expect(compact).toBeEnabled();
  await expect(compact).not.toBeChecked();
  try {
    const saved = saves(page);
    await choice(page, "Row density", "Compact").click();
    await saved;
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.goto("/side-content");
    await expect(page.locator("[data-story]").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Compact" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  } finally {
    await page.goto("/side-content");
    const saved = saves(page);
    await page.getByRole("button", { name: "Comfortable" }).click();
    await saved;
  }
  await page.goto("/settings/display");
  await expect(compact).toBeEnabled();
  await expect(compact).not.toBeChecked();
});

test("the volumes out in English go up and down, and the Current version keeps its date", async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 422/); // the date after today, on purpose
  await page.goto("/settings/reading");
  const number = page.locator(".se-count output");
  await expect(number).toHaveText(/^\d+$/);
  const before = Number(await number.textContent());
  let saved = saves(page);
  await page.getByRole("button", { name: "One more" }).click();
  await saved;
  await expect(number).toHaveText(String(before + 1));
  saved = saves(page);
  await page.getByRole("button", { name: "One fewer" }).click();
  await saved;
  await page.reload();
  await expect(number).toHaveText(String(before));

  await page.goto("/settings/rubric");
  const date = page.getByLabel(/ is Current since$/);
  await expect(date).toBeEnabled();
  const since = await date.inputValue();
  expect(since).not.toBe("");
  await date.fill("2999-01-01");
  await date.press("Enter");
  await expect(page.getByText("This date can’t be after today.")).toBeVisible();
  await date.fill("2026-05-02");
  await date.press("Enter");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(date).toHaveValue("2026-05-02");
  await date.fill(since);
  await date.press("Enter");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
});

test("the text size and the first page belong to this device", async ({ page }) => {
  const size = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  await page.goto("/settings/display");
  await choice(page, "Text size", "130%").click();
  await choice(page, "The app opens on", "Daily Log").click();
  // Only the sample is larger while he chooses.
  expect(await size()).toBe("16px");
  await page.goto("/settings/about");
  expect(await size()).toBe("20.8px");
  // A new window is a new visit: it opens on the chosen page. Home itself stays Home.
  const another = await page.context().newPage();
  await another.goto("/");
  await expect(another).toHaveURL(/\/daily-log$/);
  await another.goto("/");
  await expect(another).toHaveURL(/\/$/);
  await another.goto("/stats");
  await expect(another).toHaveURL(/\/stats$/);
  await another.close();
});

test("the log tells what happened, finds nothing for a wrong ID, and leads back", async ({
  page,
  guard,
}) => {
  await page.goto("/settings/app");
  await page.getByRole("link", { name: /^Open the log/ }).click();
  await expect(page).toHaveURL(/\/settings\/log$/);
  await expect(page).toHaveTitle("Log · Re:Zero DB");
  // The browser tests signed in a moment ago.
  await expect(page.getByText("Signed in", { exact: true }).first()).toBeVisible();
  await guard.scan("The log");
  await page.getByRole("searchbox", { name: "Search the log" }).fill("E-ZZZZZZ");
  await expect(page.getByText("Nothing in the last 30 days has “E-ZZZZZZ” in it.")).toBeVisible();
  await expect(page).toHaveURL(/\?q=E-ZZZZZZ$/);
  await page.getByRole("button", { name: "Show everything" }).click();
  await expect(page.getByText("Signed in", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "How the app is doing" }).click();
  await expect(page).toHaveURL(/\/settings\/app$/);
});

test("What’s new takes the dot off the gear", async ({ page }) => {
  await page.goto("/settings");
  const gear = page.getByRole("banner").getByRole("link", { name: "Settings" });
  await expect(gear).toHaveAccessibleDescription("Something new");
  await page.getByRole("link", { name: /^What’s new\s*New$/ }).click();
  await expect(page).toHaveURL(/\/whats-new$/);
  await expect(gear).toHaveAccessibleDescription("");
  await page.goBack();
  await expect(page.getByRole("link", { name: "What’s new", exact: true })).toBeVisible();
});

test("a sheet can't be linked without the app's Google key, and it says so", async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 422/);
  await page.goto("/settings");
  await page.getByRole("link", { name: "Google Sheet" }).click();
  await expect(page.getByText("No sheet linked yet")).toBeVisible();
  await page.getByRole("button", { name: "Link your sheet" }).click();
  const asked = page.getByRole("dialog", { name: "Link your sheet" });
  await asked.getByLabel("Link to the sheet").fill("a made-up address");
  await asked.getByRole("button", { name: "Link sheet" }).click();
  await expect(asked.getByText("This isn’t the address of a Google Sheet.")).toBeVisible();
  await asked
    .getByLabel("Link to the sheet")
    .fill("https://docs.google.com/spreadsheets/d/made-up-made-up-made-up-made-up-made-up/edit");
  await asked.getByRole("button", { name: "Link sheet" }).click();
  await expect(asked.getByText(/^The app has no Google key yet/)).toBeVisible();
  await asked.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("No sheet linked yet")).toBeVisible();
});

test("everything is downloaded as one file from the Backups room", async ({ page }) => {
  // The test server has no jobs service: the file is made up, the way it reaches the disk isn't.
  await page.route("**/api/v1/jobs/export/json", (route) =>
    route.fulfill({ json: { made: "made up" } }),
  );
  await page.goto("/settings");
  await page.getByRole("link", { name: "Backups" }).click();
  await expect(page.getByText("Backups aren’t set up yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Back up now" })).toHaveCount(0);
  await page.getByRole("button", { name: "Download everything" }).press("Enter");
  const coming = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "JSON" }).click();
  const file = await coming;
  expect(file.suggestedFilename()).toMatch(/^rezero-db-\d{4}-\d\d-\d\d\.json$/);
  expect(await file.failure()).toBeNull();
});

test("Pull takes what is ticked with the keyboard, and ends in the sheet's room", async ({
  page,
}) => {
  // The test server has no sheet: what it would find there is made up, and so is its yes.
  await page.route("**/api/v1/sheet", (route) => route.fulfill({ json: made.sheets.good }));
  await page.route("**/api/v1/previews/sheet-pull", (route) =>
    route.fulfill({ json: made.pulls.offers }),
  );
  let body: unknown;
  await page.route("**/api/v1/sheet/pull", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({
      json: { taken: 5, again: 0, words: "5 changes taken from your sheet" },
    });
  });
  await page.goto("/settings/sheet");
  await page.getByRole("button", { name: "Pull from the sheet" }).press("Enter");
  await expect(page).toHaveURL(/\/settings\/pull$/);
  await expect(page).toHaveTitle("Pull from the sheet · Re:Zero DB");
  await expect(page.getByRole("heading", { name: "Pull from the sheet", level: 1 })).toBeFocused();
  const accept = page.getByRole("button", { name: /^(Accept|Tick)/ });
  await expect(accept).toBeInViewport({ ratio: 1 });
  await page.getByRole("checkbox", { name: "The Quiet Festival" }).press("Space");
  await expect(accept).toHaveText("Accept 5 changes");
  await accept.press("Enter");
  await expect(page.getByText("5 changes taken from your sheet")).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/sheet$/);
  expect(body).toMatchObject({ take: ["p2", "p3", "p4", "p5", "p6"], leave: ["p1"] });
});
