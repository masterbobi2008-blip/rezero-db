// The one real sign-in, through the form (D8 A3): the saved cookie is what every other flow uses.
// This project records nothing (no trace, video or screenshot): it types the throwaway passphrase.
// Then a few sessions are logged for today. CI splits the tests over 3 machines (phase 34.1), and
// the made-up data holds nothing for today, so no state may count on another file having logged.
import { expect, test as setup } from "@playwright/test";
import { readFileSync } from "node:fs";
import { logPages } from "./support/flows.ts";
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

setup.describe("today's sessions", () => {
  setup.use({ storageState: authFile, reducedMotion: "reduce" });

  // Enough that the Daily Log's open day has to scroll at 320 px and at 200 % zoom (the reflow
  // sweep's known findings need that).
  setup("a few sessions are logged for today", async ({ page }) => {
    setup.slow();
    for (let session = 0; session < 8; session++) await logPages(page, 1);
  });
});
