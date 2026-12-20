// Offline logging (phase 26, D15 N1 to N5): the outbox in a real browser, against the BUILT app (the
// service worker registers only there). This is also the only test of the IndexedDB code (the
// component tests run on an in-memory store). Airplane mode is Playwright's `context.setOffline`.
import { checkAccessibility } from "../support/a11y.ts";
import {
  dailyLogIsDrawn,
  homeIsDrawn,
  logPage,
  notifications,
  openLog,
  outboxOnDevice,
  pagesTodayOnHome,
  serviceWorkerIsReady,
  typePages,
} from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

const offlineWords =
  "You’re offline. Sessions you save wait on this device and are sent when you’re back.";

test("offline: the session is kept on the device, listed, and sent once when the connection returns", async ({
  page,
  context,
  guard,
}, info) => {
  const project = info.project.name;
  guard.allowOffline();

  // Online first: Home and Log reading open once, so the device keeps their last copies, and the
  // service worker has the whole build.
  await page.goto("/");
  await homeIsDrawn(page);
  const before = await pagesTodayOnHome(page);
  await serviceWorkerIsReady(page);
  const { first } = await openLog(page);

  // Airplane mode, and a reload: the page itself opens from the service worker's cache.
  await context.setOffline(true);
  await page.reload();
  const parts = logPage(page);
  await expect(parts.panel).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(offlineWords).first()).toBeVisible();
  await expect(page.getByText(/^As of /).first()).toBeVisible();
  await expect(parts.panel).toContainText("The pages are checked when it’s sent.");
  await checkAccessibility(page, `Log reading, offline (${project})`, project);

  // Two pages, and Save: kept on this device, with the words of the design.
  await parts.to.fill(String(first + 1));
  await expect(parts.save).not.toHaveAttribute("aria-disabled", "true");
  await parts.save.click();
  await expect(notifications(page)).toContainText(
    "Saved on this device. It’s sent when you’re back online.",
  );
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "1 session waiting to send" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText(/^As of /).first()).toBeVisible();
  await checkAccessibility(page, `Home, offline with a waiting session (${project})`, project);
  await guard.scan("Home offline");

  // It is really in the device's database, once.
  expect(await outboxOnDevice(page)).toMatchObject({ waiting: 1, refused: 0 });

  // The page that lists it.
  await page.getByRole("link", { name: "1 session waiting to send" }).click();
  await expect(page.getByRole("heading", { name: "Waiting to send", level: 1 })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Volume 7");
  await checkAccessibility(page, `Waiting to send, with a session (${project})`, project);

  // Signing out would delete it: the question is asked first (and the page doesn't sign out).
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("group", { name: "Sessions waiting to send" })).toBeVisible();
  await checkAccessibility(page, `The sign-out question (${project})`, project);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Account", level: 1 })).toBeVisible();

  // The connection returns: the app sends by itself, and nothing is left waiting.
  await context.setOffline(false);
  await expect.poll(async () => (await outboxOnDevice(page)).waiting, { timeout: 20_000 }).toBe(0);
  await page.goto("/");
  await homeIsDrawn(page);
  await expect(page.getByRole("link", { name: /waiting to send|couldn’t be sent/ })).toHaveCount(0);

  // And the server has it once: two pages more today, and one row for those pages in the diary.
  expect(await pagesTodayOnHome(page)).toBe(before + 2);
  await page.goto("/daily-log");
  await dailyLogIsDrawn(page);
  await page.locator("button.dl-cell[data-today]").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Show this day in the diary" })
    .click();
  await expect(
    page.locator("button.dl-row", { hasText: `p. ${String(first)}–${String(first + 1)}` }),
  ).toHaveCount(1);
});

test("a send whose answer is lost on the way is sent again, and the server counts it once", async ({
  page,
  guard,
}) => {
  guard.allowOffline(); // an answer is dropped on purpose
  await page.goto("/");
  await homeIsDrawn(page);
  const before = await pagesTodayOnHome(page);

  const { first } = await openLog(page);
  await typePages(page, first, 2);

  // The first POST reaches the server (it saves), but its answer never gets back to the page.
  let dropped = 0;
  await page.route("**/api/v1/reading-sessions", async (route) => {
    if (route.request().method() !== "POST" || dropped > 0) {
      await route.continue();
      return;
    }
    dropped++;
    await route.fetch();
    await route.abort("connectionreset");
  });
  await logPage(page).save.click();
  await expect(notifications(page)).toContainText("Saved on this device");
  expect(dropped).toBe(1);
  await expect(page.getByRole("link", { name: "1 session waiting to send" })).toBeVisible();

  // The page tries again (when the connection "returns"): the same operation ID, so the server
  // answers with what it already saved and writes nothing more.
  await page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
  });
  await expect.poll(async () => (await outboxOnDevice(page)).waiting, { timeout: 20_000 }).toBe(0);
  await page.goto("/");
  await homeIsDrawn(page);
  expect(await pagesTodayOnHome(page)).toBe(before + 2);
});
