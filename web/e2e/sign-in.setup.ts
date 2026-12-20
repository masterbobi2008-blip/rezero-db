// The one real sign-in, through the form (D8 A3): the saved cookie is what every other flow uses.
// This project records nothing (no trace, video or screenshot): it types the throwaway passphrase.
import { expect, test as setup } from "@playwright/test";
import { readFileSync } from "node:fs";
import { authFile } from "./support/paths.ts";

setup("sign in through the form", async ({ page }) => {
  const passphrase = readFileSync(process.env.E2E_PASSPHRASE_FILE ?? "", "utf8").trim();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
  await page.getByLabel("Name").fill("ci");
  await page.getByLabel("Passphrase", { exact: true }).fill(passphrase);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Home, signed in: its "Now reading" part is drawn.
  await expect(page.getByRole("region", { name: "Now reading" })).toBeVisible({ timeout: 20_000 });
  await page.context().storageState({ path: authFile });
});
