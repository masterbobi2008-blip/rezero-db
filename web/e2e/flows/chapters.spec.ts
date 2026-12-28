// The chapter map editor (phase 47), on the made-up data through the API: typing the pages a
// volume's chapters start on, a problem at its row, all in one line, saving and coming back; the
// parts themselves; and a side story's switch and books.
import { chaptersAreDrawn, pageOf, volumeChapters } from "../support/chapters.ts";
import { notifications } from "../support/flows.ts";
import { expect, test } from "../support/test.ts";

test("a volume's start pages are typed, checked, saved and shown at once", async ({
  page,
  guard,
}, info) => {
  const laptop = info.project.name === "laptop";
  await page.goto("/volumes/5");
  await page.getByRole("button", { name: "Fill in pages" }).click();
  await expect(page).toHaveURL(new RegExp(`${volumeChapters}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Chapters of Volume 5" })).toBeVisible();
  await expect(page).toHaveTitle("Chapters of Volume 5 · Re:Zero DB");
  await expect(page.getByText("0 of 5 start pages filled in")).toBeVisible();
  // The cursor waits in the first field on the laptop; on the phone the keyboard waits for a tap.
  if (laptop) await expect(pageOf(page, "Prologue")).toBeFocused();
  else await expect(pageOf(page, "Prologue")).not.toBeFocused();
  await guard.scan("The chapter map editor");

  // Enter goes from field to field; only digits stay, four at most.
  await pageOf(page, "Prologue").fill("p.1");
  await pageOf(page, "Prologue").press("Enter");
  await expect(pageOf(page, "Chapter 1")).toBeFocused();
  await pageOf(page, "Chapter 1").pressSequentially("130");
  await pageOf(page, "Chapter 1").press("Enter");
  await expect(page.getByText("129 pages")).toBeVisible();

  // A page before the one before it: the sentence comes when the field is left, and goes at once.
  await pageOf(page, "Chapter 2").fill("11");
  await expect(page.getByText(/^Chapter 2 starts on page 11/)).toHaveCount(0);
  await pageOf(page, "Chapter 2").press("Enter");
  const sentence = page.getByText(
    "Chapter 2 starts on page 11, but Chapter 1 starts on page 130. Change one of them.",
  );
  await expect(sentence).toBeVisible();
  await expect(page.getByText("Fix 1 problem to save", { exact: true })).toBeVisible();
  await expect(page).toHaveTitle("Error: Chapters of Volume 5 · Re:Zero DB");
  // Greyed, and still pressable: it leads to the first problem.
  await page.getByRole("button", { name: "Save pages" }).click({ force: true });
  await expect(pageOf(page, "Chapter 2")).toBeFocused();
  await pageOf(page, "Chapter 2").fill("165");
  await expect(sentence).toHaveCount(0);

  // The whole row at once: too many first, then right.
  await page.getByRole("button", { name: "All in one line" }).click();
  const line = page.getByRole("textbox", { name: "Start pages in order" });
  await expect(line).toHaveValue("1 130 165");
  await line.fill("1 13 65 119 177 239");
  await line.press("Enter");
  await expect(page.getByText("6 numbers for 5 parts. Take one out or add a part.")).toBeVisible();
  await line.fill("1, 13, 65, 119, 177");
  await page.getByRole("button", { name: "Fill in the pages" }).click();
  await expect(page.getByText("5 of 5 start pages filled in").first()).toBeVisible();
  await expect(pageOf(page, "Chapter 4")).toHaveValue("177");
  await expect(line).toHaveCount(0);

  await page.getByRole("button", { name: "Save pages" }).click();
  await expect(page).toHaveURL(/\/volumes\/5$/);
  await expect(notifications(page)).toContainText("Pages saved");
  await expect(page.getByRole("heading", { level: 2, name: "Chapters" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Fill in pages" })).toHaveCount(0);
  await expect(page.locator(".vl-chapters")).toContainText("52 pages");

  // And cleared again, by the quiet way back that is there now.
  await page.getByRole("button", { name: "Edit pages" }).click();
  for (const part of ["Prologue", "Chapter 1", "Chapter 2", "Chapter 3", "Chapter 4"]) {
    await pageOf(page, part).fill("");
  }
  await expect(page.getByText("0 of 5 start pages filled in").first()).toBeVisible();
  await page.getByRole("button", { name: "Save pages" }).click();
  await expect(page.getByRole("button", { name: "Fill in pages" })).toBeVisible();
});

test("parts are added, named, moved and removed, and leaving asks first", async ({ page }) => {
  await page.goto(volumeChapters);
  await chaptersAreDrawn(page);
  const names = page.locator(".ch-row .ch-strong");
  const before = await names.allTextContents();

  await page.getByRole("button", { name: "Add a part" }).click();
  await page.getByLabel("Title").fill("The Quiet Harbour");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(names).toHaveText([...before, "Chapter 5"]);
  await expect(page.locator(".ch-row").last()).toContainText("The Quiet Harbour");
  await expect(pageOf(page, "Chapter 5")).toBeFocused();

  await page.getByRole("button", { name: "More for Chapter 5" }).click();
  await page.getByRole("button", { name: "Move up" }).click();
  await expect(names.nth(4)).toHaveText("Chapter 5");
  await expect(page.getByRole("button", { name: "More for Chapter 5" })).toBeFocused();

  await page.getByRole("button", { name: "More for Chapter 5" }).click();
  await page.getByRole("button", { name: "Remove part" }).click();
  await expect(notifications(page)).toContainText("Chapter 5 removed");
  await expect(names).toHaveText(before);
  await expect(page.getByRole("button", { name: "More for Chapter 4" })).toBeFocused();
  await notifications(page).getByRole("button", { name: "Undo" }).click();
  await expect(names).toHaveCount(before.length + 1);

  await page.getByRole("button", { name: "Cancel" }).click();
  const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
  await expect(ask).toContainText("Your changes to the parts will be lost.");
  await ask.getByRole("button", { name: "Keep editing" }).click();
  await expect(names).toHaveCount(before.length + 1);
  await page.getByRole("button", { name: "Volume 5" }).click();
  await ask.getByRole("button", { name: "Leave without saving" }).click();
  await expect(page).toHaveURL(/\/volumes\/5$/);
});

test("a side story: tracking, a prepared book's parts, and back off", async ({ page, guard }) => {
  // Its own page, whatever its ID is in this database.
  const list = await page.request.get("/api/v1/views/side-content");
  const { stories } = (await list.json()) as { stories: { id: string; title: string }[] };
  const story = stories.find((s) => s.title === "The Ferryman's Wager");
  await page.goto(`/side-content/${story?.id ?? "missing"}`);
  await page.getByRole("button", { name: "Track chapters" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Chapters of The Ferryman's Wager" }),
  ).toBeVisible();
  const track = page.getByRole("switch", { name: "Track chapters" });
  await expect(track).toBeChecked();
  await expect(page.locator(".ch-row")).toHaveCount(4);
  await guard.scan("A story's chapters");

  await page.getByRole("button", { name: "Use parts from a book" }).click();
  await guard.scan("The prepared books");
  await page.getByRole("button", { name: /^Sample Short Story Collection 1/ }).click();
  await expect(notifications(page)).toContainText("Parts from Sample Short Story Collection 1");
  await expect(page.locator(".ch-row")).toHaveCount(5);
  await notifications(page).getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".ch-row")).toHaveCount(4);

  await pageOf(page, "Prologue").fill("1");
  await pageOf(page, "Chapter 1").fill("9");
  await page.getByRole("button", { name: "Save pages" }).click();
  await expect(notifications(page)).toContainText("Pages saved");
  await expect(page.getByRole("heading", { level: 2, name: "Chapters" })).toBeInViewport();
  await page.getByRole("button", { name: "Add start page of Chapter 2" }).click();
  await expect(pageOf(page, "Chapter 2")).toBeFocused();

  // Off again: the parts and pages stay for later.
  await track.click();
  await expect(track).not.toBeChecked();
  await expect(pageOf(page, "Chapter 1")).toBeDisabled();
  await expect(pageOf(page, "Chapter 1")).toHaveValue("9");
  await page.getByRole("button", { name: "Save pages" }).click();
  await expect(page.getByRole("button", { name: "Track chapters" })).toBeVisible();
});

test("a volume that isn't begun has no editor, and its address says nothing", async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 404/);
  await page.goto("/volumes/12/chapters");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await guard.scan("A volume without an editor");
});
