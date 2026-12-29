// Rubric (phase 60), on the made-up data through the API: the way there, the formula with a story's
// numbers against that story's own page, a part, and the scoring with its links.
import { expect, test } from "../support/test.ts";

test("the formula shows a story's numbers, the same as on its own page", async ({
  page,
  guard,
}) => {
  await page.goto("/camps");
  await page
    .getByRole("navigation", { name: "Explore" })
    .getByRole("link", { name: "Rubric" })
    .click();
  await expect(page).toHaveURL(/\/rubric$/);
  await expect(page).toHaveTitle("Rubric · Re:Zero DB");
  await expect(
    page.getByRole("heading", { level: 1, name: "Rubric: Sidecontent Rating Index" }),
  ).toBeVisible();
  await guard.scan("Rubric");

  await page.getByRole("button", { name: "With a story" }).click();
  await expect(page).toHaveURL(/\/rubric\?story=/);
  const chip = page.locator(".rb-result").getByRole("img", { name: /^Score / });
  const score = (await chip.getAttribute("aria-label")) ?? "";
  const id = new URL(page.url()).searchParams.get("story") ?? "";
  await page.getByRole("button", { name: /^Craft/ }).click();
  await expect(page.getByRole("region", { name: /^Craft/ })).toBeVisible();
  await expect(page).toHaveURL(/part=craft/);
  await guard.scan("Rubric, with a story");

  await page.goto(`/side-content/${id}`);
  await expect(page.getByRole("img", { name: score }).first()).toBeVisible();
});

test("your scoring leads to a story, to Stats and back", async ({ page, guard }) => {
  await page.goto("/rubric");
  await page.getByRole("tab", { name: /scoring/i }).click();
  await expect(page).toHaveURL(/\/rubric\?show=scoring$/);
  await expect(page.getByText(/^rated with /)).toBeVisible();
  await guard.scan("Rubric, your scoring");

  await page
    .getByRole("link", { name: / highest, open / })
    .first()
    .click();
  await expect(page).toHaveURL(/\/side-content\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/rubric\?show=scoring$/);

  const group = page.getByRole("link", { name: /Open on Stats$/ }).first();
  await group.click();
  await expect(page).toHaveURL(/\/stats\?chart=scores&group=/);
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/rubric$/);
  await expect(page.getByRole("tab", { selected: true })).toHaveAccessibleName(/rules/i);
});
