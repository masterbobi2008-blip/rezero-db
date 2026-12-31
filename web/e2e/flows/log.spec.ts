// Log reading (phases 24 to 26, D10): what the form does besides the recorded run (log-pages.spec.ts):
// Cancel, pages that do not fit, and the phone's Save bar. Checks of numbers are relative.
import { checkAccessibility } from "../support/a11y.ts";
import { homeIsDrawn, logPage, pagesTodayOnHome, typePages } from "../support/flows.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";

test("Cancel goes back to where Log reading was opened from, and nothing is saved", async ({
  page,
}) => {
  await page.goto("/");
  await homeIsDrawn(page);
  const before = await pagesTodayOnHome(page);
  await page.getByRole("link", { name: "Log reading", exact: true }).click();
  await expect(logPage(page).panel).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/$/);
  await homeIsDrawn(page);
  expect(await pagesTodayOnHome(page)).toBe(before);
});

test("pages that don't fit are said so in words and Save refuses them", async ({ page }) => {
  await page.goto("/log?volume=7&from=%2F");
  const { from, to, save, panel } = logPage(page);
  await expect(panel).toBeVisible();
  await expect(from).not.toHaveValue("");
  await to.fill("99999");
  // The field is marked invalid for a screen reader, with its message beside it, and Save says it can't.
  await expect(to).toHaveAttribute("aria-invalid", "true");
  await expect(save).toHaveAttribute("aria-disabled", "true");
  // Playwright treats aria-disabled as not clickable, so the tap is forced: the page must still refuse it.
  await save.click({ force: true });
  await expect(page).toHaveURL(/\/log\?/);
  await expect(to).toHaveAttribute("aria-invalid", "true");
});

test("on a phone the Save bar and the −1 and +1 buttons work", async ({ page }, info) => {
  test.skip(!isPhoneLayout(page), "the phone layout only");
  await page.goto("/log?volume=7&from=%2F");
  const { from, to, save } = logPage(page);
  await expect(from).not.toHaveValue("");
  const first = Number(await from.inputValue());
  await typePages(page, first, 3);
  // The two buttons move the last page to the server’s next target (a plain page, or a chapter’s end),
  // so the checks are only the direction.
  const typed = Number(await to.inputValue());
  await page.getByRole("button", { name: "One page more" }).click();
  await expect.poll(async () => Number(await to.inputValue())).toBeGreaterThan(typed);
  const more = Number(await to.inputValue());
  await page.getByRole("button", { name: "One page less" }).click();
  await expect.poll(async () => Number(await to.inputValue())).toBeLessThan(more);
  // The Save bar holds Save and Cancel; Save is a real button there.
  await expect(page.locator(".lg-savebar")).toBeVisible();
  await expect(save).toBeVisible();
  // The sweeps do not type pages, so the step buttons are scanned here, where they are on the screen.
  await checkAccessibility(
    page,
    `Log reading, the step buttons (${info.project.name})`,
    info.project.name,
  );
});

test("the light on the thread goes to the page at once, before the server has answered", async ({
  page,
}) => {
  await page.goto("/log?volume=7&from=%2F");
  const { from, to } = logPage(page);
  await expect(from).not.toHaveValue("");
  const thread = page.getByRole("slider", { name: "Pages to, on the thread" });
  await expect(thread).toBeAttached();
  // From here on the server's answers wait until the test lets them go.
  let letGo = () => {};
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  await page.route("**/api/v1/previews/log", async (route) => {
    await held;
    await route.continue();
  });
  const page5 = String(Number(await from.inputValue()) + 4);
  await to.fill(page5);
  await expect(thread).toHaveValue(page5);
  await expect(page.locator(".lg-tip")).toHaveText(page5);
  letGo();
  await expect(thread).toHaveValue(page5);
});
