// Journey (phases 49 and 50), on the made-up data through the API: the way there, the picture, an
// arc, a volume and side stories opened, a day's window, Back, and the picture as a table.
import { openSection } from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

test("Reading leads there; an arc opens under the picture, and Back brings his own back", async ({
  page,
  guard,
}) => {
  await page.goto("/settings");
  await (await openSection(page, "Reading")).getByRole("link", { name: "Journey" }).click();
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

test("a volume opens with its days; a day opens its window, steps, and leads to the Daily Log", async ({
  page,
  guard,
}) => {
  await page.goto("/journey");
  await page.getByRole("button", { name: /^Volume 3, \d+ reading days$/ }).click();
  await expect(page).toHaveURL(/\/journey\?open=volume-3$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Volume 3", exact: true }),
  ).toBeVisible();
  await guard.scan("Journey, a volume");

  // A day a part was finished on: its window says so.
  const days = page.getByRole("group", { name: "Days of Volume 3" });
  const day = days.getByRole("button", { name: /pages, finished / }).first();
  await day.click();
  await expect(page).toHaveURL(/open=volume-3&day=\d+$/);
  const window = page.getByRole("dialog");
  await expect(window.getByText(/^p\. .+ pages, finished /)).toBeVisible();
  await guard.scan("Journey, a day's window");
  const title = await window.getByRole("heading").textContent();
  await window.getByRole("button", { name: /^Day after/ }).click();
  await expect(window.getByRole("heading")).not.toHaveText(title ?? "");
  await window.getByRole("button", { name: /^Day before/ }).click();
  await expect(window.getByRole("heading")).toHaveText(title ?? "");

  // Stepping replaced the step, so one Back closes the window and another the volume.
  await page.goBack();
  await expect(window).toHaveCount(0);
  await expect(page).toHaveURL(/\/journey\?open=volume-3$/);
  await day.click();
  await window.getByRole("link", { name: "Show this day in the Daily Log" }).click();
  await expect(page).toHaveURL(/\/daily-log\?day=\d{4}-\d{2}-\d{2}$/);
  await expect(page.locator("h3:focus, h4:focus")).toContainText(
    (title ?? "").replace(/ \d{4}$/, ""),
  );
  await page.goBack();
  await expect(window).toBeVisible();
});

test("side stories open as a list that leads to the stories; Escape brings his arc back", async ({
  page,
  guard,
}) => {
  await page.goto("/journey");
  await page.getByRole("button", { name: /^Side stories after Volume 1, / }).click();
  await expect(page).toHaveURL(/open=after-1$/);
  const stories = page.getByRole("list", { name: "Stories, in the order you read them" });
  await expect(stories.getByRole("link").first()).toBeVisible();
  await guard.scan("Journey, side stories");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/journey$/);
  await page.goBack();
  await stories.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/side-content\/[\w-]+$/);
});

test("the days of an arc are one stop for the keyboard, on a wide screen", async ({ page }) => {
  await page.goto("/journey");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  test.skip(
    (page.viewportSize()?.width ?? 0) <= 1000,
    "A day is pressed in the picture only there",
  );
  const days = page.getByRole("slider", { name: "Days of Arc 1" });
  await days.focus();
  await page.keyboard.press("Home");
  await expect(days).toHaveAttribute("aria-valuenow", "1");
  await page.keyboard.press("ArrowDown");
  await expect(days).toHaveAttribute("aria-valuenow", "8");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/journey\?day=8$/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(days).toBeFocused();
});
