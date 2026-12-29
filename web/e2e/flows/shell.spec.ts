// The app shell (phase 19, D10; NAV-10, A11Y-2): the skip link, the landmarks, where the focus goes
// after a page change, and that a Tab never lands under a sticky bar or the Log button.
import { homeIsDrawn, openSection } from "../support/flows.ts";
import { pretendInstalled } from "../support/pages.ts";
import { walkFocus } from "../support/reflow.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";

test("the skip link is the first Tab stop and moves the focus to the page's main part", async ({
  page,
}) => {
  await page.goto("/");
  await homeIsDrawn(page);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport(); // out of sight until it has the focus, then shown
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
});

test("the landmarks: a banner, the sections' navigation, one main part and one level-1 heading", async ({
  page,
}) => {
  await page.goto("/");
  await homeIsDrawn(page);
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveCount(1);
  if (isPhoneLayout(page)) {
    await expect(page.getByRole("banner").getByRole("button", { name: "Menu" })).toBeVisible();
  } else {
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("listitem")).toHaveText([
      "Home",
      "Reading",
      "Side content",
      "Explore",
    ]);
    await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  }
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test.describe("with the page changes at full motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("after a page change the focus goes to the new page's main part, and the title follows", async ({
    page,
  }) => {
    await page.goto("/");
    await homeIsDrawn(page);
    if (isPhoneLayout(page)) {
      await page.getByRole("button", { name: "Menu" }).click();
      await page.getByRole("menuitem", { name: "Side content" }).click();
    } else {
      await page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Side content" })
        .click();
    }
    await expect(page).toHaveURL(/\/side-content$/);
    await expect(page.locator("main#main")).toBeFocused();
    await expect(page).toHaveTitle(/^Side content · /);
    await page.goBack();
    await homeIsDrawn(page);
    await expect(page.locator("main#main")).toBeFocused();
  });
});

test("the phone's Menu opens and closes from the keyboard, and the focus comes back to it", async ({
  page,
}) => {
  test.skip(!isPhoneLayout(page), "the phone layout only");
  await page.goto("/");
  await homeIsDrawn(page);
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  const items = page.getByRole("menu");
  await expect(items).toBeVisible();
  await expect(items.getByRole("menuitem")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(items).toBeHidden();
  await expect(menu).toBeFocused();
});

test("the menu of Reading: the keyboard, a page, its tabs, and Back", async ({ page }) => {
  await page.goto("/daily-log");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const list = await openSection(page, "Reading");
  await expect(list.getByRole("link")).toHaveCount(5);
  await expect(list.getByRole("link", { name: "Daily Log" })).toBeFocused();
  await expect(list.getByRole("link", { name: "Daily Log" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  const opener = page.getByRole("button", { name: isPhoneLayout(page) ? "Menu" : /^Reading\b/ });
  await expect(opener).toBeFocused();

  await openSection(page, "Reading");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/volumes$/);
  await expect(list).toHaveCount(0);
  await expect(page.locator("main#main")).toBeFocused();

  const tabs = page.getByRole("navigation", { name: "Reading", exact: true });
  await expect(tabs.getByRole("link", { name: "Volumes" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect(page.locator("main#main")).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(/\/volumes$/);
});

test("Explore's menu leads to its last page, and the old address of Reading leads on", async ({
  page,
}) => {
  await page.goto("/reading");
  await expect(page).toHaveURL(/\/daily-log$/);
  const list = await openSection(page, "Explore");
  await expect(list.getByRole("listitem")).toHaveCount(5);
  // Since phase 65 every page of both menus is built.
  await expect(list.getByText("Comes later")).toHaveCount(0);
  await list.getByRole("link", { name: "How it’s calculated" }).click();
  await expect(page).toHaveURL(/\/guide$/);
});

test.describe("the installed app on a phone", () => {
  test("the sheet stands on the bar, and the bar goes on working", async ({ page }) => {
    test.skip(!isPhoneLayout(page), "the phone layout only");
    await pretendInstalled(page);
    await page.goto("/daily-log");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const bar = page.getByRole("navigation", { name: "Sections" });
    const reading = await openSection(page, "Reading");
    await bar.getByRole("button", { name: /^Explore/ }).click();
    await expect(page.getByRole("list", { name: "Explore", exact: true })).toBeVisible();
    await expect(reading).toHaveCount(0);
    await page.getByTestId("menu-scrim").click({ position: { x: 20, y: 20 } });
    await expect(page.getByRole("list", { name: "Explore", exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(/\/daily-log$/);
  });

  test("the bottom bar holds the sections with Log in the middle, and a Tab never lands under it", async ({
    page,
  }) => {
    test.skip(!isPhoneLayout(page), "the phone layout only");
    await pretendInstalled(page);
    await page.goto("/");
    await homeIsDrawn(page);
    const bar = page.getByRole("navigation", { name: "Sections" });
    await expect(bar.getByRole("listitem")).toHaveText([
      "Home",
      "Reading",
      "Log",
      "Side content",
      "Explore",
    ]);
    expect(await walkFocus(page)).toEqual([]);
  });
});

for (const path of ["/", "/daily-log", "/log?volume=7"]) {
  test(`${path}: a Tab never lands under the top bar, the bottom bar or the Log button`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    if (path === "/") await homeIsDrawn(page);
    expect(await walkFocus(page)).toEqual([]);
  });
}
