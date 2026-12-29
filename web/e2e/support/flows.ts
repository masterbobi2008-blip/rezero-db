// Small helpers the flows share. They only drive and read the page like a person would (roles,
// labels and words first). Every check of a number is RELATIVE ("went up by 3"), because the
// tests share one database and run in an order that may change; and no test may ever finish a volume,
// because that moves the made-up reading position (the hidden values would then show legitimately).
import { expect, type Locator, type Page } from "@playwright/test";

/** The snackbar's region (React Aria's toast region, labelled "Notifications"). */
export function notifications(page: Page): Locator {
  return page.getByRole("region", { name: "Notifications" });
}

/** Home's "This week" strip: today's pages, read from the words a screen reader gets ("Sunday, today: 3 pages"). */
export async function pagesTodayOnHome(page: Page): Promise<number> {
  const label = page.locator('li.hm-weekday[aria-current="date"] .sr-only');
  await expect(label).toBeAttached();
  const text = (await label.textContent()) ?? "";
  const match = /today: ([\d,]+) pages?/.exec(text);
  return match?.[1] === undefined ? 0 : Number(match[1].replaceAll(",", ""));
}

/** Waits for Home to be drawn (its parts are in, not skeletons). */
export async function homeIsDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("region", { name: "This week" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("region", { name: "Now reading" })).toBeVisible();
}

/**
 * Opens the menu of Reading or Explore (phase 52.1): under its button in the wide top bar, or the
 * sheet, from the installed app's bottom bar or the browser tab's Menu. Its list of pages.
 */
export async function openSection(page: Page, name: "Reading" | "Explore"): Promise<Locator> {
  const own = page.getByRole("button", { name: new RegExp(`^${name}\\b`) });
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await expect(own.or(menu).first()).toBeVisible();
  if (await menu.isVisible()) {
    await menu.click();
    await page.getByRole("menuitem", { name: new RegExp(`^${name}\\b`) }).click();
  } else {
    await own.click();
  }
  const list = page.getByRole("list", { name, exact: true });
  await expect(list).toBeVisible();
  return list;
}

/** Goes to Side content inside the visit: by the top bar, the bottom bar or the browser tab's Menu. */
export async function openSideContent(page: Page): Promise<void> {
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  const own = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Side content" });
  await expect(own.or(menu).first()).toBeVisible();
  if (await menu.isVisible()) {
    await menu.click();
    await page.getByRole("menuitem", { name: "Side content" }).click();
  } else {
    await own.click();
  }
  await expect(page).toHaveURL(/\/side-content/);
}

/** The Daily Log's "Pages … in total" tile as a number. */
export async function totalPagesOnDailyLog(page: Page): Promise<number> {
  const value = page.locator("li.dl-tile", { hasText: "in total" }).locator(".dl-tile-value");
  await expect(value).toBeVisible();
  const text = (await value.textContent()) ?? "";
  const digits = /[\d,]+/.exec(text)?.[0] ?? "0";
  return Number(digits.replaceAll(",", ""));
}

/** Waits for the Daily Log to be drawn. */
export async function dailyLogIsDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Calendar", level: 2 })).toBeVisible({
    timeout: 15_000,
  });
}

/** The Log reading page's parts. */
export function logPage(page: Page) {
  return {
    from: page.getByLabel("Pages from", { exact: true }),
    to: page.getByLabel("Pages to", { exact: true }),
    save: page.getByRole("button", { name: "Save session" }),
    panel: page.getByRole("complementary", { name: "This session" }),
  };
}

/** Opens Log reading on Volume 7 (reached, a long book that a few pages never finish) and says where it starts. */
export async function openLog(page: Page, from = "/"): Promise<{ first: number }> {
  await page.goto(`/log?volume=7&from=${encodeURIComponent(from)}`);
  const { from: field, panel } = logPage(page);
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(field).not.toHaveValue("");
  return { first: Number(await field.inputValue()) };
}

/** Types "Pages to" so that `count` pages are logged and waits until the server's live line says so. */
export async function typePages(page: Page, first: number, count: number): Promise<{ to: number }> {
  const to = first + count - 1;
  const parts = logPage(page);
  await parts.to.fill(String(to));
  await expect(parts.panel).toContainText(
    `${count === 1 ? "1 page" : `${String(count)} pages`} read`,
  );
  await expect(parts.save).not.toHaveAttribute("aria-disabled", "true");
  return { to };
}

/** Logs `count` pages of Volume 7 for today, online, and waits until Home shows the snackbar. */
export async function logPages(page: Page, count: number): Promise<{ from: number; to: number }> {
  const { first } = await openLog(page);
  const { to } = await typePages(page, first, count);
  await logPage(page).save.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(notifications(page)).toContainText(/\S/);
  return { from: first, to };
}

/** Waits until the page is controlled by the service worker, whose cache then holds the build (offline needs both). */
export async function serviceWorkerIsReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 20_000,
  });
}

/** The device's outbox (IndexedDB `rezero-db`, store `outbox`), counted by status: a sent entry stays as a record. */
export async function outboxOnDevice(
  page: Page,
): Promise<{ waiting: number; refused: number; sent: number }> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("rezero-db");
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error ?? new Error("indexedDB.open failed"));
      };
    });
    const rows = await new Promise<{ status?: string }[]>((resolve, reject) => {
      const request = db.transaction("outbox", "readonly").objectStore("outbox").getAll();
      request.onsuccess = () => {
        resolve(request.result as { status?: string }[]);
      };
      request.onerror = () => {
        reject(request.error ?? new Error("getAll failed"));
      };
    });
    db.close();
    const count = (status: string) => rows.filter((row) => row.status === status).length;
    return { waiting: count("waiting"), refused: count("refused"), sent: count("sent") };
  });
}
