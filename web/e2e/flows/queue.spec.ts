// The Reading Queue (phase 43), on the made-up data through the API: the way there, adding, moving
// by buttons, by the phone's mode and by dragging, Undo, pages, the pace, and a move made offline.
// Every test leaves the queue as it found it: the others share the database.
import type { Page } from "@playwright/test";
import { notifications, openSection } from "../support/flows.ts";
import { answerQueue, made, queueIsDrawn } from "../support/queue.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";

/** The planned items' IDs, in order. */
const order = (page: Page) =>
  page
    .locator(".rq-list [data-place]")
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.place ?? ""));

const nameOf = async (page: Page, id: string) =>
  ((await page.locator(`[data-name="${id}"]`).textContent()) ?? "").trim();

const undo = async (page: Page, words: string | RegExp) => {
  await notifications(page).getByRole("button", { name: "Undo" }).click();
  await expect(notifications(page)).toContainText(words);
};

/** One step up: a button on the laptop, the move mode on the phone. */
async function up(page: Page, id: string): Promise<void> {
  const name = await nameOf(page, id);
  await page.locator(`[data-name="${id}"]`).click();
  if (isPhoneLayout(page)) {
    await page.getByRole("button", { name: `Move ${name}`, exact: true }).click();
    await page.getByRole("button", { name: "Up", exact: true }).click();
  } else {
    await page.getByRole("button", { name: `Move ${name} up`, exact: true }).click();
  }
}

test("Reading leads there, and a row opens in the address", async ({ page, guard }) => {
  await page.goto("/settings");
  await (await openSection(page, "Reading")).getByRole("link", { name: "Reading Queue" }).click();
  await expect(page).toHaveURL(/\/queue$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/pages left · done by/);
  await expect(page).toHaveTitle(/^Done by .+ · Reading Queue · Re:Zero DB$/);
  await queueIsDrawn(page);
  const [first] = await order(page);
  const row = page.locator(`[data-name="${first ?? ""}"]`);
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(/\/queue\?open=/);
  await expect(page.getByText(/^#\d+ in your queue/)).toBeVisible();
  await guard.scan("Reading Queue");
  await page.reload();
  await expect(row).toHaveAttribute("aria-expanded", "true");
});

test("something typed by hand is added, moved, removed and put back", async ({ page }) => {
  await page.goto("/queue");
  await queueIsDrawn(page);
  const before = await order(page);
  await page
    .getByRole("button", { name: /^Add after / })
    .last()
    .click();
  await page.getByRole("searchbox").fill("Lamp fair programme");
  await page.getByRole("button", { name: 'Add "Lamp fair programme" by hand' }).click();
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("Lamp fair programme");
  await page.getByRole("textbox", { name: "Pages" }).fill("20");
  await page.getByRole("textbox", { name: "Pages" }).press("Enter");
  await expect(notifications(page)).toContainText("Added after");
  await expect.poll(async () => (await order(page)).length).toBe(before.length + 1);
  const added = (await order(page)).find((id) => !before.includes(id)) ?? "";
  expect(await nameOf(page, added)).toBe("Lamp fair programme");
  await expect(page.locator(`[data-name="${added}"]`)).toBeFocused();

  // One step up: the date is the server's, and a mark says by how much it moved.
  await up(page, added);
  await expect.poll(async () => (await order(page)).at(-1)).not.toBe(added);
  if (isPhoneLayout(page)) await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(notifications(page)).toContainText("Moved after");
  await undo(page, "Put back");
  await expect.poll(async () => (await order(page)).at(-1)).toBe(added);

  // Removing leaves the queue as it was.
  const row = page.locator(`[data-name="${added}"]`);
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(notifications(page)).toContainText("Removed Lamp fair programme");
  await expect.poll(() => order(page)).toEqual(before);
});

test("a row dragged by its grip lands where the frame stood", async ({ page }) => {
  test.skip(isPhoneLayout(page), "the phone has the move mode only (the picks)");
  await page.goto("/queue");
  await queueIsDrawn(page);
  const before = await order(page);
  const dragged = before.at(-1) ?? "";
  const target = before.at(-3) ?? "";
  const grip = page.locator(`[data-place="${dragged}"] .rq-grip`);
  await grip.scrollIntoViewIfNeeded();
  const from = await grip.boundingBox();
  const to = await page.locator(`[data-place="${target}"]`).boundingBox();
  if (from === null || to === null) throw new Error("the rows have no place on the page");
  await page.mouse.move(from.x + 8, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 8, to.y + to.height + 10, { steps: 8 });
  await expect(page.getByText(/^Lands here · done by /)).toBeVisible();
  await page.mouse.up();
  await expect(notifications(page)).toContainText("Moved after");
  const after = await order(page);
  expect(after).not.toEqual(before);
  expect(after.indexOf(dragged)).toBeLessThan(before.length - 1);
  await undo(page, "Put back");
  await expect.poll(() => order(page)).toEqual(before);
});

test("a tried pace changes the page and nothing else", async ({ page }) => {
  await page.goto("/queue");
  await queueIsDrawn(page);
  const heading = page.getByRole("heading", { level: 1 });
  const before = (await heading.textContent()) ?? "";
  await page.locator('[data-do="pace"]').click();
  await page.getByRole("textbox", { name: "Pages a day" }).fill("90");
  await expect(heading).not.toHaveText(before);
  await expect(page.getByRole("button", { name: "Save 90 a day" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(heading).toHaveText(before);
  await page.reload();
  await expect(heading).toHaveText(before);
});

test("a page count is changed in its row, and Undo puts it back", async ({ page }) => {
  await page.goto("/queue");
  await queueIsDrawn(page);
  const count = page.locator('.rq-list [data-do^="pages-"]').last();
  const before = (await count.textContent()) ?? "";
  const pages = Number(before.replace(/\D/g, ""));
  await count.click();
  const row = page.locator(".rq-list [data-place]").last();
  await row.getByRole("textbox").fill(String(pages + 5));
  await row.getByRole("textbox").press("Enter");
  await expect(notifications(page)).toContainText("Saved");
  await expect(count).toHaveText(`${String(pages + 5)} pages`);
  await undo(page, "Put back");
  await expect(count).toHaveText(before);
});

test("a move made offline waits, and is sent when the connection is back", async ({
  page,
  context,
  guard,
}) => {
  guard.allowOffline();
  await answerQueue(page, made.sampleQueue);
  let sent: unknown;
  await page.route("**/api/v1/queue/items/map/place", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ json: made.saved(made.movedQueue, "Moved after Volume 7") });
  });
  await page.goto("/queue");
  await queueIsDrawn(page);
  await context.setOffline(true);
  await expect(page.getByText(/You can still move things/).first()).toBeVisible();
  await up(page, "map");
  await expect(page.getByText("Waiting to send")).toBeVisible();
  if (isPhoneLayout(page)) await page.getByRole("button", { name: "Done", exact: true }).click();
  expect(sent).toBeUndefined();
  await context.setOffline(false);
  await expect(page.getByText("Waiting to send")).toBeHidden();
  expect(sent).toMatchObject({ after: "volume-7" });
});
