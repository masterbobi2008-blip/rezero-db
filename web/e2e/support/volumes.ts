// The Volumes pages as the made-up data can't show them (phase 45): a volume being read, chapters
// with no pages, no chapters and no stories. The unit tests' made-up answers stand in for the API's.
import type { Page } from "@playwright/test";
import * as made from "../../src/pages/volumes/fixture.ts";

export { made };

export const volumesView = "**/api/v1/views/volumes";

export const answerVolume = async (page: Page, volume: typeof made.volume6) => {
  await page.route(`${volumesView}/${String(volume.number)}`, (route) =>
    route.fulfill({ json: volume }),
  );
};
