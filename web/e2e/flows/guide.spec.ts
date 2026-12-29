// How it's calculated (phase 65), on the made-up data through the API: the way there, the numbers
// against their own pages, jumping, searching, and coming from another page.
import type { Page } from "@playwright/test";
import { openSection } from "../support/flows.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });

test("the menu leads there, and an example is its page's own number", async ({ page, guard }) => {
  await page.goto("/stats");
  // "11.9 pages a day, 23.7 per reading day", as Stats says it.
  const pace =
    (await page
      .getByText(/^[\d.]+ pages a day, /)
      .first()
      .textContent()) ?? "";
  const list = await openSection(page, "Explore");
  await list.getByRole("link", { name: "How it’s calculated" }).click();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page).toHaveTitle("How it’s calculated · Re:Zero DB");
  const topic = page.getByRole("region", { name: "Pace" });
  const [perDay, perReadingDay] = [...pace.matchAll(/[\d.]+/g)].map(String);
  await expect(topic.getByText(`= ${perDay ?? "?"} a day`)).toBeVisible();
  await expect(
    topic.getByText(new RegExp(`reading days? =\\s${perReadingDay ?? "?"}$`)),
  ).toBeVisible();
  await guard.scan("How it's calculated");
});

test("a topic is chosen, scrolled to, and one step back", async ({ page }) => {
  await page.goto("/guide");
  await expect(heading(page, "Journey day")).toBeVisible();
  const button = page.getByRole("button", { name: /^Topics: / });
  const phone = isPhoneLayout(page);
  if (phone) await button.click();
  await page
    .getByRole("navigation", { name: "Topics" })
    .getByRole("link", { name: "Streaks and rest days" })
    .click();
  // The last topic reaches the top too, clear of the bars, and has the focus.
  await expect(page).toHaveURL(/#streaks$/);
  await expect(heading(page, "Streaks and rest days")).toBeFocused();
  await expect(heading(page, "Streaks and rest days")).toBeInViewport();
  await expect
    .poll(async () => (await heading(page, "Streaks and rest days").boundingBox())?.y ?? 999)
    .toBeLessThan(170);
  if (phone) await expect(button).toHaveAccessibleName("Topics: Streaks and rest days");
  // Scrolling writes the topic without a step, so Back leads to the top.
  await heading(page, "Pace").evaluate((h) => {
    h.scrollIntoView({ block: "start", behavior: "instant" });
  });
  await expect(page).toHaveURL(/#pace$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(heading(page, "Journey day")).toBeInViewport();
});

test("the search finds words in a topic, and Escape clears it", async ({ page }) => {
  await page.goto("/guide");
  await expect(heading(page, "Journey day")).toBeVisible();
  if (isPhoneLayout(page)) await page.getByRole("button", { name: /^Topics: / }).click();
  const field = page.getByRole("searchbox", { name: "Search the topics" });
  await field.fill("ends the streak");
  const result = page.getByRole("navigation", { name: "Topics" }).getByRole("link");
  await expect(result).toHaveCount(1);
  await field.press("ArrowDown");
  await expect(result).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#streaks$/);
  await expect(
    page.getByRole("region", { name: "Streaks and rest days" }).locator("mark"),
  ).toHaveText("ends the streak");
});

test("from an info icon a topic lies on its plate, and leads right back", async ({ page }) => {
  await page.goto("/stats");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/guide?from=stats#pace");
  const others = page.locator(".gd-topic:not(.gd-plate)");
  await expect(others.first()).toHaveCSS("opacity", "0.42");
  await expect(heading(page, "Pace")).toBeInViewport();
  await page.mouse.move(300, 400);
  await page.keyboard.press("PageDown");
  await expect(others.first()).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: "Back to Stats" }).click();
  await expect(page).toHaveURL(/\/stats$/);
});

test("an info icon answers in a bubble, and Read more leads there and back", async ({
  page,
  guard,
}) => {
  await page.goto("/stats");
  const icon = page.getByRole("button", { name: "How your reading days are calculated" });
  await icon.scrollIntoViewIfNeeded();
  await icon.click();
  const bubble = page.getByRole("dialog", { name: "Streaks and rest days" });
  const more = bubble.getByRole("link", { name: "Read more" });
  await expect(more).toBeFocused();
  await expect(bubble.getByText(/ days? − .* =\s.* rest days?$/)).toBeVisible();
  await guard.scan("An info icon's bubble");
  // Escape gives the focus back; a press anywhere else closes it too.
  await page.keyboard.press("Escape");
  await expect(bubble).toBeHidden();
  await expect(icon).toBeFocused();
  await icon.click();
  await expect(bubble).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(bubble).toBeHidden();

  await icon.click();
  const line = (await bubble.locator(".if-line").textContent())?.replace("\u00a0", " ");
  const place = await page.evaluate(() => window.scrollY);
  await more.click();
  await expect(page).toHaveURL(/\/guide\?from=stats#streaks$/);
  const topic = page.getByRole("region", { name: "Streaks and rest days" });
  await expect(topic).toHaveClass(/gd-plate/);
  await expect(topic.getByText(line ?? "?")).toBeVisible();
  await topic.getByRole("button", { name: "Back to Stats" }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(place);
});

test("every page's icon says its own number", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "How the journey day is calculated" }).click();
  const day = await page.getByRole("heading", { level: 1 }).textContent();
  await expect(page.locator(".if-line")).toContainText(`= ${/[\d,]+/.exec(day ?? "")?.[0] ?? "?"}`);
  await page.goto("/queue");
  await page.getByRole("button", { name: "How the finish date is calculated" }).click();
  const left = /^[\d,]+/.exec((await page.locator("#rq-title").textContent()) ?? "")?.[0] ?? "?";
  await expect(page.locator(".if-line")).toContainText(`${left} ÷ `);
  await page.goto("/volumes/6");
  await page.getByRole("button", { name: "How the days read are calculated" }).click();
  await page.getByRole("link", { name: "Read more" }).click();
  await expect(page).toHaveURL(/from=volume-6#started-finished-days$/);
  await page.getByRole("button", { name: "Back to Volume 6" }).click();
  await expect(page).toHaveURL(/\/volumes\/6$/);
});
