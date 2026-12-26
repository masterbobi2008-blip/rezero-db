// Edit story's states (phase 36). The made-up data holds no story waiting to be confirmed, so
// the form's answer is stood in for, with the unit tests' made-up story and choices. The real
// answers and saves are covered by flows/story-form.spec.ts.
import type { Page } from "@playwright/test";
import * as made from "../../src/pages/story-form/fixture.ts";

export const editPath = "/side-content/sample-1/edit";
export const formView = "**/api/v1/views/story-form/sample-1";

const focus = [
  { text: "Hollis", kind: "person", id: "p8", name: "Hollis" },
  { text: "the old keeper" },
  { text: "|" },
  { text: "Tidewater Mill", kind: "place", id: "l3", name: "Tidewater Mill" },
];

export async function answerForm(page: Page): Promise<void> {
  await page.route(formView, (route) =>
    route.fulfill({
      json: {
        id: "sample-1",
        toConfirm: true,
        values: { ...made.toConfirmStory, rating: made.ratedStory.rating },
        choices: made.choices,
      },
    }),
  );
  // The made-up ID is no real one, so the server is not asked about it.
  await page.route("**/api/v1/previews/story", (route) =>
    route.fulfill({ json: { problems: [], focus } }),
  );
}
