// Sign in (phase 30, D8 A3, A11Y-6): a locked page leads to the form; a wrong passphrase gives the one
// plain answer and no session; the right one lands where the person was going; Sign out ends it.
// This test records nothing (no trace, video or screenshot): it types the throwaway passphrase.
import { readFileSync } from "node:fs";
import { expect, test } from "../support/test.ts";

test.use({
  storageState: { cookies: [], origins: [] },
  trace: "off",
  video: "off",
  screenshot: "off",
});

test("a locked page leads to sign-in, and the right passphrase leads back; Sign out ends it", async ({
  page,
  guard,
}) => {
  // The browser logs the 401 it is given while signed out; nothing else may be logged.
  guard.allowConsole(/status of 401/);
  const passphrase = readFileSync(process.env.E2E_PASSPHRASE_FILE ?? "", "utf8").trim();

  // 1. A locked page, signed out: the form, with where to go afterwards in the address.
  await page.goto("/log?volume=7");
  await expect(page).toHaveURL(/\/sign-in\?.*next=/);
  await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
  expect((await page.request.get("/api/v1/session")).status()).toBe(401);

  // 2. Nothing typed: the form says so and sends nothing.
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Fill in both." })).toBeVisible();

  // 3. A wrong passphrase: one plain answer, and still no session.
  await page.getByLabel("Name").fill("ci");
  await page.getByLabel("Passphrase", { exact: true }).fill("not the passphrase");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "don’t match" })).toBeVisible();
  expect((await page.request.get("/api/v1/session")).status()).toBe(401);

  // 4. The passphrase can be shown and hidden (a screen reader and a password manager both need the field).
  const field = page.getByLabel("Passphrase", { exact: true });
  await expect(field).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(field).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide" }).click();
  await expect(field).toHaveAttribute("type", "password");

  // 5. The right one: back to the page that was asked for, signed in.
  await field.fill(passphrase);
  await page.getByRole("button", { name: "Sign in" }).click();
  // (The router writes a number-like value back as JSON text, so volume=7 may come back as volume="7".)
  await expect(page).toHaveURL(/\/log\?volume=(7|%227%22)/);
  await expect(page.getByRole("heading", { name: "Log reading", level: 1 })).toBeVisible();
  expect((await page.request.get("/api/v1/session")).status()).toBe(200);

  // 6. Sign out (from the Account page): the session ends and the locked page leads to the form again.
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Account", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  expect((await page.request.get("/api/v1/session")).status()).toBe(401);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
});
