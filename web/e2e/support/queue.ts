// The Reading Queue as the made-up data can't show it (phase 43): nothing planned, nothing at all,
// pages unknown, a tried pace. The unit tests' made-up answers stand in for the API's.
import { expect, type Page } from "@playwright/test";
import * as made from "../../src/pages/queue/fixture.ts";

export { made };

const api = "**/api/v1";
export const queueView = `${api}/views/queue`;

export const answerQueue = async (page: Page, queue: typeof made.sampleQueue) => {
  await page.route(queueView, (route) => route.fulfill({ json: queue }));
  await page.route(`${queueView}/*/places`, (route) => route.fulfill({ json: made.places }));
  await page.route(`${api}/previews/queue-search`, (route) => route.fulfill({ json: made.found }));
  await page.route(`${api}/previews/queue-pace`, (route) =>
    route.fulfill({ json: made.triedPace }),
  );
};

/** The page has its answer: only then is there a list. */
export async function queueIsDrawn(page: Page): Promise<void> {
  await expect(page.locator("[data-place]").first()).toBeVisible();
}
