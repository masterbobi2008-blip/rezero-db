// Rankings (phase 41), on the made-up data through the API: the way there from Side content, a
// filter that lives in the address and re-ranks the list, and coming back from a story.
import { expect, test } from "../support/test.ts";

test("Side content leads there, an arc re-ranks it, and Back undoes the arc", async ({ page }) => {
  await page.goto("/side-content");
  const tabs = page.getByRole("navigation", { name: "Side content", exact: true });
  await tabs.getByRole("link", { name: "Rankings" }).click();
  await expect(page).toHaveURL(/\/rankings$/);
  const podium = page.getByRole("list", { name: "The podium" });
  await expect(podium).toBeVisible();
  const subtitle = page.locator(".rk-subtitle");
  await expect(subtitle).toContainText(/\d+ stories scored with v3/);
  await expect(page.getByText(/overall/).first()).toBeHidden();
  const all = await page.locator(".rk-row").count();

  const arc = page.getByRole("group", { name: "Arc" }).getByRole("button", { name: /^Arc 1/ });
  await arc.click();
  await expect(page).toHaveURL(/arc=1/);
  await expect(arc).toHaveAttribute("aria-pressed", "true");
  await expect(subtitle).toContainText(/ of \d+ stories · Arc 1/);
  await expect(podium.getByText(/^Rank 1 of \d+, \d+ overall$/)).toBeAttached();
  await expect.poll(() => page.locator(".rk-row").count()).toBeLessThan(all);

  await page.goBack();
  await expect(subtitle).toContainText(/scored with v3/);
  await expect.poll(() => page.locator(".rk-row").count()).toBe(all);
});

test("a status filter counts as you pick, and Clear all puts the list back", async ({
  page,
}, info) => {
  const phone = info.project.name === "phone";
  await page.goto("/rankings");
  await expect(page.getByRole("list", { name: "The podium" })).toBeVisible();
  await page.getByRole("button", { name: phone ? "Filters" : /More filters/ }).click();
  const status = page.getByRole("group", { name: "Status" });
  await status.getByRole("button", { name: /^Completed/ }).click();
  await expect(page).toHaveURL(/status=completed/);
  await expect(page.locator(".rk-subtitle")).toContainText("1 filter");
  if (phone) {
    await page.getByRole("button", { name: /^Show \d+ stor/ }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", { name: "Filters" }).click();
  }
  await page.getByRole("button", { name: "Clear all" }).first().click();
  await expect(page).not.toHaveURL(/status=/);
});

test("coming back from a story keeps the place and the filter", async ({ page }) => {
  await page.goto("/rankings?status=completed");
  const row = page.locator(".rk-list [data-story]").last();
  await expect(row).toBeAttached();
  const id = await row.getAttribute("data-story");
  await row.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  const isLink = await row.evaluate((el) => el.tagName === "A");
  await (isLink ? row : row.getByRole("link")).click();
  await expect(page.locator(".st-title h1")).toBeVisible();
  await page.getByRole("button", { name: "Rankings", exact: true }).click();
  await expect(page).toHaveURL(/\/rankings\?status=completed/);
  await expect(page.locator(`[data-story="${id ?? ""}"]`)).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before / 2);
});
