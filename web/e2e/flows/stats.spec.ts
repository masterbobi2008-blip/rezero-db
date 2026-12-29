// Stats (phase 52), on the made-up data through the API: the way there, the three charts, a week
// and its way to the Daily Log, a book, a score group and its way to Rankings, and More stats.
import { homeIsDrawn, openSection, openSideContent } from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

test("Reading leads there; the charts change, and Back returns to the one before", async ({
  page,
  guard,
}) => {
  await page.goto("/settings");
  await (await openSection(page, "Reading")).getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect(page).toHaveTitle("Stats · Re:Zero DB");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    /^[\d,]+ pages read in \d+ days/,
  );
  const weeks = page.getByRole("group", { name: "Weeks" }).getByRole("button");
  expect(await weeks.count()).toBeGreaterThan(12);
  await guard.scan("Stats");

  const tabs = page.getByRole("tablist", { name: "Charts" }).getByRole("tab");
  await tabs.nth(1).click();
  await expect(page).toHaveURL(/\/stats\?chart=total$/);
  await expect(
    page.getByRole("group", { name: "Months" }).getByRole("button").first(),
  ).toBeVisible();
  await tabs.nth(2).click();
  await expect(page).toHaveURL(/\/stats\?chart=scores$/);
  await expect(page.getByRole("heading", { name: "Scores of the side stories" })).toBeVisible();
  await page.goBack();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
});

test("a week opens into its days, and leads to the Daily Log and back", async ({ page, guard }) => {
  await page.goto("/stats");
  const week = page
    .getByRole("group", { name: "Weeks" })
    .getByRole("button", { name: /[1-9]\d* pages$/ });
  await week.first().click();
  await expect(page).toHaveURL(/\/stats\?week=\d{4}-\d{2}-\d{2}$/);
  const title = page.getByRole("heading", { level: 3 });
  const first = (await title.textContent()) ?? "";
  await guard.scan("Stats, a week");
  await page.getByRole("button", { name: "The week after" }).click();
  await expect(title).not.toHaveText(first);
  await page.getByRole("button", { name: "The week before" }).click();
  await expect(title).toHaveText(first);

  await page.getByRole("link", { name: "Open in the Daily Log" }).click();
  await expect(page).toHaveURL(/\/daily-log\?day=\d{4}-\d{2}-\d{2}$/);
  await expect(page.locator("h3:focus, h4:focus")).toBeVisible();
  await page.goBack();
  await expect(title).toHaveText(first);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/stats$/);
  await expect(title).toHaveCount(0);
});

test("the keyboard moves along the weeks and opens one", async ({ page }) => {
  await page.goto("/stats");
  const last = page.getByRole("group", { name: "Weeks" }).getByRole("button").last();
  await last.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(last).not.toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 3 })).toBeVisible();
  const at = page.url();
  await page.keyboard.press("ArrowLeft");
  await expect(page).not.toHaveURL(at);
  await expect(page.locator("button[aria-pressed='true'][data-week]")).toBeFocused();
});

test("a finished volume on the shelf leads to its page", async ({ page }) => {
  await page.goto("/stats?chart=total");
  await page.getByRole("button", { name: /^Volume 2, finished / }).click();
  await expect(page).toHaveURL(/chart=total&volume=2$/);
  await page.getByRole("link", { name: "Open Volume 2" }).click();
  await expect(page).toHaveURL(/\/volumes\/2$/);
});

test("a score group lists its stories, and Rankings opens at it", async ({ page, guard }) => {
  await page.goto("/stats?chart=scores");
  // The lowest group with stories: it never stands whole on the podium.
  const group = page.locator("button[data-group]:enabled").last();
  const key = await group.getAttribute("data-group");
  await group.click();
  await expect(page).toHaveURL(new RegExp(`chart=scores&group=${key ?? ""}$`));
  await guard.scan("Stats, a score group");
  const heading = (await page.getByRole("heading", { level: 3 }).textContent()) ?? "";
  await page.getByRole("link", { name: /in Rankings$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/rankings\\?group=${key ?? ""}$`));
  await expect(page.getByRole("heading", { level: 2, name: heading })).toBeFocused();
  await expect(page.getByRole("heading", { level: 2, name: heading })).toBeInViewport();
});

test("the table is remembered, and More stats leads to the lists", async ({ page, guard }) => {
  await page.goto("/stats");
  await page.getByRole("button", { name: "Table" }).click();
  await expect(page.getByRole("table", { name: "Pages per week" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("table", { name: "Pages per week" })).toBeVisible();
  await page.getByRole("button", { name: "More stats" }).click();
  await expect(page).toHaveURL(/more=open$/);
  await guard.scan("More stats");
  await page.getByRole("link", { name: /side-story pages still to read$/ }).click();
  await expect(page).toHaveURL(/\/side-content\?status=upcoming/);
});

test("after Home and a story the chart stands exactly where it stands on its own", async ({
  page,
}) => {
  // Every page's styles stay loaded during a visit, so this opens them one after another.
  const places = async () => {
    await expect(page.getByRole("tablist", { name: "Charts" })).toBeVisible();
    return page.evaluate(() => {
      const at = (e: Element | null) => {
        const box = e?.getBoundingClientRect();
        return box === undefined ? null : [box.x, box.y + window.scrollY, box.width, box.height];
      };
      const stage = document.querySelector("[role=tabpanel]");
      return [at(stage), at(stage?.firstElementChild ?? null)];
    });
  };
  await page.goto("/stats");
  const alone = await places();
  await page.goto("/");
  await homeIsDrawn(page);
  await openSideContent(page);
  await page.getByRole("button", { name: "Covers" }).click();
  await page.getByRole("main").getByRole("listitem").getByRole("link").first().click();
  await expect(page.locator(".st-title h1")).toBeVisible();
  await (await openSection(page, "Reading")).getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect.poll(places).toEqual(alone);
});
