// Add entry and Edit story (phase 36) on the real server and the made-up data. Every test adds
// its own story and deletes it again, so the other files' counts stay as they were.
import type { Page } from "@playwright/test";
import { answerForm, editPath } from "../support/story-form.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";

/** A made-up name no other test or machine has used. */
const madeName = (what: string) => `The Browser ${what} ${String(Date.now())}`;

const nameBox = (page: Page) => page.getByRole("textbox", { name: "Name" });

/** Fills a name and the first arc, adds the story and waits for the list. */
async function addStory(page: Page, name: string): Promise<void> {
  await page.goto("/side-content/new");
  await nameBox(page).fill(name);
  await page.locator("#sf-arc").click();
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: "Add entry" }).click();
  await expect(page).toHaveURL(/\/side-content$/);
  await expect(page.getByText("Entry added")).toBeVisible();
}

/** Opens the named story's page from the list, by searching for it. */
async function openStory(page: Page, name: string): Promise<void> {
  await page.goto(`/side-content?view=covers&q=${encodeURIComponent(name)}`);
  await page.locator("[data-story]").first().getByRole("link").click();
  await expect(page.locator(".st-title h1")).toHaveText(name);
}

async function openEdit(page: Page, name: string): Promise<void> {
  await openStory(page, name);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(nameBox(page)).toHaveValue(name);
}

async function deleteStory(page: Page, name: string): Promise<void> {
  await openStory(page, name);
  // On the phone Delete is on the About tab, unless the story is too empty to have tabs.
  const about = page.getByRole("tab", { name: "About" });
  if (isPhoneLayout(page) && (await about.count()) > 0) await about.click();
  await page.getByRole("button", { name: "Delete story" }).click();
  await expect(page).toHaveURL(/\/side-content(\?.*)?$/);
}

test("add a story, change it, and see it in the list again", async ({ page }) => {
  const name = madeName("Lantern");
  await addStory(page, name);

  await openEdit(page, name);
  await page.getByRole("textbox", { name: "Pages" }).fill("12");
  await expect(page.getByText("1 change")).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();

  await openEdit(page, name);
  await expect(page.getByRole("textbox", { name: "Pages" })).toHaveValue("12");
  await deleteStory(page, name);
});

test("an empty form says what to fix and adds nothing", async ({ page, guard }) => {
  // Pressed before the check has answered, the save is refused and lists the same problems.
  guard.allowConsole(/status of 422/);
  await page.goto("/side-content/new");
  await expect(nameBox(page)).toBeVisible();
  await expect(async () => {
    await page.getByRole("button", { name: "Add entry" }).click();
    await expect(page.locator("#sf-problems")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page).toHaveURL(/\/side-content\/new$/);
});

test("leaving with a change asks first", async ({ page }) => {
  await page.goto("/side-content");
  await page.goto("/side-content/new");
  await nameBox(page).fill(madeName("Unsaved"));
  await page.getByRole("button", { name: "Cancel" }).click();
  const question = page.getByRole("alertdialog");
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/\/side-content\/new$/);
  await page.getByRole("button", { name: "Cancel" }).click();
  await question.getByRole("button", { name: "Leave without saving" }).click();
  await expect(page).toHaveURL(/\/side-content$/);
});

test("a story changed elsewhere is settled field by field", async ({ page, context, guard }) => {
  const name = madeName("Twice");
  await addStory(page, name);
  await openEdit(page, name);

  const other = await context.newPage();
  await openEdit(other, name);
  await other.getByRole("textbox", { name: "Pages" }).fill("11");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByText("Changes saved")).toBeVisible();
  await other.close();

  guard.allowConsole(/status of 409/);
  await page.getByRole("textbox", { name: "Pages" }).fill("12");
  await page.getByRole("button", { name: "Save changes" }).click();
  const question = page.getByRole("dialog");
  await expect(question).toContainText("changed on your other device");
  await question.getByRole("button", { name: "Save these" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();

  await openEdit(page, name);
  await expect(page.getByRole("textbox", { name: "Pages" })).toHaveValue("12");
  await deleteStory(page, name);
});

// The rating (phase 37).

const valueBox = (page: Page, component: string) =>
  page.getByRole("textbox", { name: `${component} value` });

async function rate(page: Page, values: Record<string, string>): Promise<void> {
  for (const [component, value] of Object.entries(values)) {
    await valueBox(page, component).fill(value);
  }
}

const four = { Character: "2.50", World: "1.10", Reach: "2.60", Craft: "0.30" };

test("rate a story, see the score on its page, then clear it", async ({ page }) => {
  const name = madeName("Scored");
  await addStory(page, name);

  await openEdit(page, name);
  await rate(page, four);
  await expect(page.locator(".sf-panel")).toContainText("4.78 + 0.30");
  await expect(page.locator(".sf-panel")).toContainText("5.08");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();

  await openStory(page, name);
  await expect(page.locator("main").getByText("5.08").first()).toBeVisible();

  await openEdit(page, name);
  await expect(valueBox(page, "World")).toHaveValue("1.10");
  await valueBox(page, "Craft").fill("0.5");
  await expect(page.getByText("1 change")).toBeVisible();
  await valueBox(page, "Craft").fill("0.30");
  await expect(page.getByText("No changes yet")).toBeVisible();
  await page.getByRole("button", { name: "Clear rating" }).click();
  await expect(valueBox(page, "World")).toHaveValue("");
  await page.getByRole("button", { name: "Undo clearing" }).click();
  await expect(valueBox(page, "World")).toHaveValue("1.10");
  await page.getByRole("button", { name: "Clear rating" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();

  await openEdit(page, name);
  await expect(valueBox(page, "World")).toHaveValue("");
  await deleteStory(page, name);
});

test("a rating out of range or half filled can't be saved", async ({ page, guard }) => {
  const name = madeName("Halfway");
  await addStory(page, name);
  await openEdit(page, name);

  // Pressed before the check has answered, the save is refused and lists the same problems.
  guard.allowConsole(/status of 422/);
  await valueBox(page, "World").fill("6");
  await expect(page.getByText("World goes from 0 to 5.")).toBeVisible();
  await valueBox(page, "World").fill("2");
  await expect(page.getByText("A half-filled rating can’t be saved.")).toBeVisible();
  await expect(async () => {
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.locator("#sf-problems")).toBeVisible({ timeout: 1000 });
  }).toPass();
  // The sentence is in the bar's list and at the row.
  await expect(page.getByText("or clear the rating").first()).toBeVisible();
  await rate(page, four);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  await deleteStory(page, name);
});

// The made-up data holds no story waiting to be confirmed, so the form's answers are stood in.
test("the names in the focus note are added by a press", async ({ page }) => {
  await answerForm(page);
  await page.goto(editPath);
  await page.getByRole("button", { name: "Hollis", exact: true }).click();
  await expect(page.getByRole("button", { name: "Make Hollis Main" })).toBeVisible();
  await page.getByRole("button", { name: "Add all 1" }).click();
  await expect(page.getByText("Everything in the note is added")).toBeVisible();
});

test("a story picked from the library brings its pages, its PDF and its notes", async ({
  page,
}) => {
  // One of the made-up library's stories (internal/fakedata). It goes to the Trash at the end,
  // so the next project finds it offered again.
  const name = "The Lamplighter's Cat";
  await page.goto("/side-content/new");
  await nameBox(page).pressSequentially("lamplighter's c");
  const list = page.getByRole("listbox", { name: "In your library" });
  await expect(list.getByRole("option", { name: new RegExp(name) })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(nameBox(page)).toHaveValue(name);
  await expect(page.getByRole("textbox", { name: "Pages" })).toHaveValue("24");
  await page.getByRole("button", { name: "Add entry" }).click();
  await expect(page.getByText("Entry added")).toBeVisible();

  await openStory(page, name);
  await expect(page.getByRole("link", { name: "Open the PDF in a new tab" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Translator’s notes" })).toBeVisible();

  // It is his now, so it isn't offered a second time.
  await page.goto("/side-content/new");
  const answer = page.waitForResponse((r) => r.url().includes("/previews/library"));
  await nameBox(page).pressSequentially("lamplighter's c");
  await answer;
  await expect(page.getByRole("option", { name: new RegExp(name) })).toHaveCount(0);
  await nameBox(page).fill("");
  await deleteStory(page, name);
});
