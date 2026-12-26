// The Story page's states the made-up data can't show (every one of its stories is confirmed and
// queued, and none is empty): the API's answer is stood in for, with the unit tests' made-up
// stories. The real answer is checked by the flow that opens a story from the list.
import type { Page } from "@playwright/test";
import * as made from "../../src/pages/story/fixture.ts";

export { made };

type Story = typeof made.lantern;

export const storyPath = "/side-content/sample-1";
export const storyView = "**/api/v1/views/stories/sample-1";

export const answerStory = async (page: Page, story: Story) => {
  // The browser job runs no media service (phase 38): "is this file still stored?" is stood in for.
  await page.route("**/api/v1/media/files/*/status", (route) =>
    route.fulfill({ json: { missing: false } }),
  );
  await page.route(storyView, (route) => route.fulfill({ json: made.viewOf(story) }));
};
