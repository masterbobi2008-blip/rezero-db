// A story's page (phase 33's design, on the server since phase 34). A real story from the made-up
// data goes there and back and opens offline; confirming and deleting are stood in for, because no
// made-up story is waiting to be confirmed or free to be deleted (the Go tests save for real).
import { serviceWorkerIsReady } from "../support/flows.ts";
import { answerStory, made, storyPath } from "../support/story.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";
import type { Page } from "@playwright/test";

/** On the phone, Delete sits at the end of the About tab. */
async function showAbout(page: Page): Promise<void> {
  if (isPhoneLayout(page)) await page.getByRole("tab", { name: "About" }).click();
}

test("open a story from the list, then go back to the same filters", async ({ page }) => {
  await page.goto("/side-content?status=completed&view=covers");
  await page.locator("[data-story]").first().getByRole("link").click();
  await expect(page).toHaveURL(/\/side-content\/[0-9a-f-]{36}/);
  await expect(page.locator(".st-title h1")).toBeVisible();
  await showAbout(page);
  // Every made-up story is in the queue, so none can be deleted, and the page says why.
  await expect(page.getByText(/You can’t delete this story/)).toBeAttached();

  await page.getByRole("button", { name: "Side content", exact: true }).click();
  await expect(page).toHaveURL(/\/side-content\?.*status=completed/);
});

test("a story opened before shows its copy offline", async ({ page, guard }) => {
  await page.goto("/side-content?view=covers");
  await serviceWorkerIsReady(page);
  await page.locator("[data-story]").first().getByRole("link").click();
  const title = page.locator(".st-title h1");
  await expect(title).toBeVisible();
  const name = await title.textContent();
  // The copy is written after the answer is shown.
  await page.waitForFunction(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("rezero-db");
      request.onsuccess = () => {
        resolve(request.result);
      };
    });
    const keys = await new Promise<IDBValidKey[]>((resolve) => {
      const request = db.transaction("views").objectStore("views").getAllKeys();
      request.onsuccess = () => {
        resolve(request.result);
      };
    });
    db.close();
    return keys.some((key) => typeof key === "string" && key.startsWith("views|story|"));
  });

  guard.allowOffline();
  await page.context().setOffline(true);
  await page.reload();
  await expect(title).toHaveText(name ?? "");
  await expect(page.getByText(/As of /)).toBeVisible();
  await showAbout(page);
  await expect(page.getByRole("button", { name: "Delete story" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("confirming sends the version the page saw, and the bar goes", async ({ page }) => {
  await answerStory(page, made.lantern);
  let sent: unknown;
  await page.route("**/api/v1/side-stories/sample-1/confirm", async (route) => {
    sent = route.request().postDataJSON();
    await answerStory(page, { ...made.lantern, toConfirm: false, version: 2 });
    await route.fulfill({ json: { id: "sample-1", version: 2 } });
  });
  await page.goto(storyPath);
  await page.getByRole("button", { name: "Confirm entry" }).click();
  await expect(page.locator(".st-confirm")).toHaveCount(0);
  await expect(page.getByText("to confirm")).toHaveCount(0);
  expect(sent).toEqual({ baseVersion: 1 });
});

test("the phone's tabs stay in the address", async ({ page }) => {
  await answerStory(page, made.lantern);
  await page.goto(storyPath);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  test.skip(!isPhoneLayout(page), "the tabs are the phone's and the tablet's");
  await page.getByRole("tab", { name: "Rating" }).click();
  await expect(page).toHaveURL(/tab=rating/);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Rating" })).toHaveAttribute("aria-selected", "true");
});

test("a story with nothing in it can be deleted, with Undo", async ({ page }) => {
  await answerStory(page, made.ending);
  await page.route("**/api/v1/side-stories/sample-1?**", (route) =>
    route.fulfill({ json: { id: "sample-1", version: 2, message: "Story deleted" } }),
  );
  await page.route("**/api/v1/side-stories/sample-1/restore", (route) =>
    route.fulfill({ json: { id: "sample-1", version: 3, message: "Story restored" } }),
  );
  await page.goto(storyPath);
  await page.getByRole("button", { name: "Delete story" }).click();
  await expect(page).toHaveURL(/\/side-content$/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("An Alternate Ending");
});
