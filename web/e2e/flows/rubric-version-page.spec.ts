// The page of one version (phase 63), on the made-up data through the API: what v2 did to the
// scores, against a story's own page, and a Draft from its first rating to its end.
import type { Page } from "@playwright/test";
import { tidyVersions } from "../support/rubric.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";

test.afterEach(async ({ page }) => {
  await tidyVersions(page);
});

const heading = (page: Page) => page.getByRole("heading", { level: 1 });

test("v2's page shows each Shift, the same as on the story's page", async ({ page, guard }) => {
  await page.goto("/rubric?show=versions");
  await page.getByRole("link", { name: / v2$/ }).click();
  await expect(page).toHaveURL(/\/rubric\/v2$/);
  await expect(page).toHaveTitle("v2 · Re:Zero DB");
  await expect(page.getByText("v2, Archived")).toBeVisible();
  await guard.scan("Rubric version");

  // The three counts are the stories in the three lists.
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(3);
  for (const tab of await tabs.all()) {
    const count = await tab.locator("b").innerText();
    if (await tab.isDisabled()) {
      expect(count).toBe("0");
      continue;
    }
    await tab.click();
    await expect(page.locator(".vs-row")).toHaveCount(Number(count));
  }

  // One story opened: Back closes it, and its own page has the same Shift.
  const row = page.locator(".vs-row").first();
  const shift = await row.locator(".vs-shift span").first().innerText();
  await row.click();
  await expect(page).toHaveURL(/[?&]story=/);
  const link = page.getByRole("link", { name: "Open the story" });
  await expect(link).toBeVisible();
  await guard.scan("Rubric version, a story open");
  await page.goBack();
  await expect(link).toHaveCount(0);
  await row.click();
  await link.click();
  await expect(page).toHaveURL(/\/side-content\//);
  await expect(page.locator(".st-title h1")).toBeVisible();
  const rating = page.getByRole("tab", { name: "Rating" });
  if (isPhoneLayout(page) && (await rating.count()) > 0) await rating.click();
  await expect(page.getByText(shift).first()).toBeVisible();
  await page.goBack();
  await expect(link).toBeVisible();

  // The Current version has no page of its own.
  await page.goto("/rubric/v3");
  await expect(page).toHaveURL(/\/rubric$/);
});

test("a Draft gets its first ratings and is deleted with them", async ({ page, guard }) => {
  await page.goto("/rubric/new");
  await page.getByRole("textbox", { name: "Code" }).fill("e2e-2");
  await page.getByRole("textbox", { name: "Name" }).fill("A Made-up Sum");
  await page.getByText("The sum of the parts").click();
  for (const [n, part, to] of [
    ["1", "Mood", "8"],
    ["2", "Pace", "2"],
  ] as const) {
    await page.getByRole("textbox", { name: `Part ${n}`, exact: true }).fill(part);
    await page.getByRole("textbox", { name: `${part}, from` }).fill("0");
    await page.getByRole("textbox", { name: `${part}, to` }).fill(to);
  }
  await page.getByRole("button", { name: "Add Draft" }).click();
  await expect(page).toHaveURL(/\/rubric\/e2e-2$/);
  await expect(page.getByRole("heading", { name: "Nothing rated with e2e-2 yet" })).toBeVisible();

  // The story's form opens at the Draft's rows, and a save comes back here.
  await page.getByRole("button", { name: "Rate a story" }).click();
  await expect(page).toHaveURL(/\/edit\?rate=e2e-2$/);
  await expect(page.locator(":focus")).toHaveAccessibleName(/Mood/);
  await page.keyboard.type("7");
  const pace = page.getByRole("textbox", { name: /Pace/ }).first();
  await pace.fill("1.5");
  await guard.scan("Edit story, rating with a Draft");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/rubric\/e2e-2$/);
  await expect(page.locator(".vs-card")).toHaveCount(1);
  await expect(page.locator(".vs-card")).toContainText("8.50");
  await expect(page.getByText(/^1 of \d+ stories rated with e2e-2$/)).toBeVisible();
  await guard.scan("Rubric version, a Draft with one rating");

  // The next one is another story.
  const first = (await page.locator(".vs-card strong").innerText()).trim();
  await page.getByRole("button", { name: "Rate next story" }).click();
  await expect(page).toHaveURL(/\/edit\?rate=e2e-2$/);
  await expect(page.getByRole("textbox", { name: "Name" })).not.toHaveValue(first);
  await page.goBack();
  await expect(heading(page)).toHaveText("A Made-up Sum");

  await page.getByRole("button", { name: "More for e2e-2" }).click();
  await page.getByRole("menuitem", { name: "Delete Draft" }).click();
  const question = page.getByRole("dialog", { name: "Delete e2e-2 and its 1 rating?" });
  await expect(question).toBeVisible();
  await question.getByRole("button", { name: "Delete Draft" }).click();
  await expect(page.getByText("e2e-2 deleted")).toBeVisible();
  await expect(page).toHaveURL(/\/rubric\?show=versions$/);
  // Its address leads nowhere now; until here nothing asked for it.
  guard.allowConsole(/status of 404/);
  await page.goto("/rubric/e2e-2");
  await expect(page.getByRole("heading", { level: 1, name: /not found/i })).toBeVisible();
});
