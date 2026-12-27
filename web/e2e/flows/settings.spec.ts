// Settings (phase 39): "Show all covers" is kept by the server and only changes pictures.
import { expect, test } from "../support/test.ts";

test("Show all covers is saved on the server, and off again", async ({ page }) => {
  await page.goto("/settings");
  const toggle = page.getByRole("switch", { name: "Show all covers" });
  await expect(toggle).toBeEnabled();
  await expect(toggle).not.toBeChecked();
  const press = async () => {
    // The switch's own input is hidden under its drawing, so the words are pressed.
    const saved = page.waitForResponse(
      (r) => r.url().endsWith("/api/v1/settings") && r.request().method() === "PATCH",
    );
    await page.getByText("Show all covers", { exact: true }).click();
    expect((await saved).status()).toBe(200);
  };
  try {
    await press();
    await expect(toggle).toBeChecked();
    await page.reload();
    await expect(toggle).toBeChecked();
    // No title or name comes with it: the guard searches everything the page was sent.
    await page.goto("/side-content?view=covers");
    await expect(page.locator("[data-story]").first()).toBeVisible();
  } finally {
    await page.goto("/settings");
    await expect(toggle).toBeEnabled();
    if (await toggle.isChecked()) await press();
  }
  await expect(toggle).not.toBeChecked();
});
