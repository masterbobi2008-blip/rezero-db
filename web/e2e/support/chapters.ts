// The chapter map editor (phase 47): Volume 5 of the made-up data has five parts without pages, and
// Volume 4 none. A story's states stand on the unit tests' made-up answers.
import { expect, type Locator, type Page } from "@playwright/test";
import * as made from "../../src/pages/chapters/fixture.ts";

export { made };

export const volumeChapters = "/volumes/5/chapters";
export const volumeChaptersView = "**/api/v1/views/volumes/5/chapters";
export const storyChapters = "/side-content/sample-1/chapters";

export const pageOf = (page: Page, part: string): Locator =>
  page.getByRole("textbox", { name: `${part} starts on page` });

export async function chaptersAreDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 2, name: "Start pages" })).toBeVisible();
}

export async function answerStoryChapters(page: Page, editor = made.storyEditor): Promise<void> {
  await page.route("**/api/v1/views/stories/sample-1/chapters", (route) =>
    route.fulfill({ json: editor }),
  );
  await page.route("**/api/v1/previews/stories/sample-1/chapters", (route) =>
    route.fulfill({ json: { check: editor.check } }),
  );
}

/** Two pages that can't be right, with their sentences showing. */
export async function typeProblems(page: Page): Promise<void> {
  await pageOf(page, "Prologue").fill("1");
  await pageOf(page, "Chapter 1").fill("13");
  await pageOf(page, "Chapter 2").fill("11");
  await pageOf(page, "Chapter 4").fill("999");
  await pageOf(page, "Prologue").focus();
  await expect(page.getByText("Fix 2 problems to save", { exact: true })).toBeVisible();
}
