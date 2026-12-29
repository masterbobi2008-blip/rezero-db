// The Rubric page's saves (phase 61), on the made-up data through the API: a Draft added, renamed,
// changed and deleted, another version made Current with every list following, and Undo. Each test
// puts everything back: the others share this database.
import type { Page } from "@playwright/test";
import { expect, test } from "../support/test.ts";

interface Rubric {
  code: string;
  versions: { code: string; name: string; status: string; stamp: string }[];
}

const rubricNow = async (page: Page): Promise<Rubric> =>
  (await (await page.request.get("/api/v1/views/rubric")).json()) as Rubric;

/** A test that stopped halfway leaves nothing behind. */
test.afterEach(async ({ page }) => {
  const opId = () => crypto.randomUUID().replace(/^(.{14})4/, (_, head: string) => `${head}7`);
  let rubric = await rubricNow(page);
  const v3 = rubric.versions.find((v) => v.code === "v3");
  if (rubric.code !== "v3" && v3 !== undefined) {
    await page.request.put("/api/v1/rubric/versions/v3/current", {
      data: {
        opId: opId(),
        stamp: v3.stamp,
        now: rubric.code,
        undo: false,
        undated: false,
        draft: false,
      },
    });
    rubric = await rubricNow(page);
  }
  for (const v of rubric.versions.filter((x) => x.code.startsWith("e2e-"))) {
    await page.request.delete(`/api/v1/rubric/versions/${v.code}?stamp=${v.stamp}&opId=${opId()}`);
  }
});

const heading = (page: Page) => page.getByRole("heading", { level: 1 });

test("a Draft is added, renamed and deleted", async ({ page, guard }) => {
  guard.allowConsole(/status of 422/); // the taken code
  await page.goto("/rubric?show=versions");
  await page.getByRole("button", { name: "Add Draft" }).click();
  await expect(page).toHaveTitle("Add Draft · Re:Zero DB");
  await expect(heading(page)).toHaveText("Add Draft");

  // A code that is taken is said under its field, and nothing typed is lost.
  await page.getByRole("textbox", { name: "Code" }).fill("V3");
  await page.getByRole("textbox", { name: "Name" }).fill("A Made-up Sum");
  await page.getByText("The sum of the parts").click();
  await page.getByRole("textbox", { name: "Part 1", exact: true }).fill("Mood");
  await page.getByRole("textbox", { name: "Mood, from" }).fill("0");
  await page.getByRole("textbox", { name: "Mood, to" }).fill("8");
  await page.getByRole("textbox", { name: "Part 2", exact: true }).fill("Pace");
  await page.getByRole("textbox", { name: "Pace, from" }).fill("-1");
  await page.getByRole("textbox", { name: "Pace, to" }).fill("2");
  await expect(page.getByText("Score = Mood + Pace")).toBeVisible();
  await expect(page.getByText("From −1 to 10, kept between 0 and 10.")).toBeVisible();
  await page.getByRole("button", { name: "Add Draft" }).click();
  await expect(page.getByText("You already have a v3.")).toBeVisible();
  await guard.scan("Add Draft, a taken code");

  // Leaving asks first.
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog", { name: "You have unsaved changes" })).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("textbox", { name: "Code" }).fill("e2e-1");
  await page.getByRole("button", { name: "Add Draft" }).click();
  await expect(page.getByText("e2e-1 added")).toBeVisible();
  await expect(page).toHaveURL(/\/rubric\?show=versions$/);
  await expect(page.getByRole("heading", { level: 3, name: "A Made-up Sum" })).toBeVisible();

  await page.getByRole("button", { name: "More for e2e-1" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Another Made-up Sum");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name saved")).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Another Made-up Sum" })).toBeVisible();

  await page.getByRole("button", { name: "More for e2e-1" }).click();
  await page.getByRole("menuitem", { name: "Delete Draft" }).click();
  await expect(page.getByRole("dialog", { name: "Delete e2e-1?" })).toBeVisible();
  await guard.scan("Rubric, deleting a Draft");
  await page.getByRole("button", { name: "Delete Draft" }).click();
  await expect(page.getByText("e2e-1 deleted")).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Another Made-up Sum" })).toHaveCount(0);
});

test("a part's items and note are changed in place and put back", async ({ page, guard }) => {
  guard.allowConsole(/status of 422/); // the range that is too small
  await page.goto("/rubric?part=character");
  await page.getByRole("button", { name: "Edit part: Character" }).click();
  await expect(page).toHaveURL(/edit=yes/);
  const note = page.getByRole("textbox", { name: "Note" });
  const before = await note.inputValue();

  // A range that leaves out a value already given is refused, with the value.
  const to = page.getByRole("textbox", { name: "To" });
  const most = await to.inputValue();
  await to.fill("0.01");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^You’ve already given .+, so this can’t be lower\.$/)).toBeVisible();
  await guard.scan("Rubric, a range that is too small");
  await to.fill(most);

  await note.fill("A made-up note");
  await page.getByRole("button", { name: /^World/ }).click();
  await expect(page.getByRole("dialog", { name: "You have unsaved changes" })).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Character saved")).toBeVisible();
  await expect(page.getByText("A made-up note")).toBeVisible();
  await expect(page).not.toHaveURL(/edit=yes/);

  await page.getByRole("button", { name: "Edit part: Character" }).click();
  await note.fill(before);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("A made-up note")).toHaveCount(0);

  // Discarding closes the fields and saves nothing.
  await page.getByRole("button", { name: "Edit part: Character" }).click();
  await note.fill("Something else");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(page.getByText("Something else")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit part: Character" })).toBeVisible();
});

test("every list follows another Current version, and Undo brings all of it back", async ({
  page,
  guard,
}) => {
  await page.goto("/rankings");
  const list = page.locator("main");
  await expect(list).toContainText("Rank 1");
  const before = await list.innerText();

  await page.goto("/rubric");
  await page.getByRole("tab", { name: /^Versions/ }).click();
  await page.getByRole("button", { name: "More for v2" }).click();
  await page.getByRole("menuitem", { name: "Make Current" }).click();
  const window = page.getByRole("dialog", { name: "Make v2 Current?" });
  await expect(window.getByRole("row")).toHaveCount(5);
  await guard.scan("Rubric, making a version Current");
  // Back closes the window, not the page.
  await page.goBack();
  await expect(window).toHaveCount(0);
  await expect(page).toHaveURL(/\/rubric\?show=versions$/);

  await page.getByRole("button", { name: "More for v2" }).click();
  await page.getByRole("menuitem", { name: "Make Current" }).click();
  await page.getByRole("button", { name: "Make v2 Current" }).click();
  await expect(page.getByText("v2 is Current", { exact: true })).toBeVisible();
  await expect(page.getByText(/^v2, Current/)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("v3 is Current again")).toBeVisible();
  await expect(page.getByText(/^v3, Current since /)).toBeVisible();

  await page.goto("/rankings");
  await expect.poll(() => list.innerText()).toBe(before);
});

test("a story without a score gets its reason in place", async ({ page, guard }) => {
  await page.goto("/rubric?show=scoring");
  await page.getByRole("button", { name: "Add reason" }).click();
  const group = page.locator(".rb-reason", { hasText: "No reason noted" });
  const story = group.getByRole("link").first();
  const title = await story.innerText();
  const id = ((await story.getAttribute("href")) ?? "").replace(/^.*\//, "");
  await page.getByRole("textbox", { name: "Why has it no score?" }).fill("A made-up reason");
  await guard.scan("Rubric, adding a reason");
  await page.getByRole("button", { name: "Save reason" }).click();
  await expect(page.getByText("Reason saved")).toBeVisible();
  const noted = page.locator(".rb-reason", { hasText: "A made-up reason" });
  await expect(noted.getByRole("link", { name: title })).toBeVisible();

  // It is the story's own note; taken away again for the tests after this one.
  const version = async () => {
    const rubric = (await (await page.request.get("/api/v1/views/stories/" + id)).json()) as {
      version: number;
    };
    return rubric.version;
  };
  const answer = await page.request.patch(`/api/v1/side-stories/${id}`, {
    data: { baseVersion: await version(), ratingNote: null },
  });
  expect(answer.ok()).toBe(true);
});
