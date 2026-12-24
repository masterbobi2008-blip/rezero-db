// Every page and open state the sweeps (accessibility, hidden values, reflow, focus) visit. A page
// phase adds its own lines here ("from here on, every page phase adds its own flow"): the address,
// how to know it is drawn, and how to open each state worth checking (a picker, a dialog, a menu).
import { expect, type Page } from "@playwright/test";
import { dailyLogIsDrawn, homeIsDrawn, logPage } from "./flows.ts";

export interface PageState {
  /** Said in a failure, so it names the page and the state. */
  name: string;
  path: string;
  /** Waits until the page is drawn (the heading is always checked). */
  drawn?: (page: Page) => Promise<void>;
  /** Opens a state on the drawn page: `phone` is true in the phone layout (a sheet, not a pop-up). */
  open?: (page: Page, phone: boolean) => Promise<void>;
  /** Only in the phone layout (the Menu button) or only in the wide one. */
  only?: "phone" | "wide";
  /** The phone layout of the installed app (the bottom bar and Log reading's Save bar). */
  installed?: boolean;
  /** Looked at without a session. */
  signedOut?: boolean;
  /** The crash panel is the point. */
  crash?: boolean;
}

async function dialogIsOpen(page: Page): Promise<void> {
  await expect(page.getByRole("dialog").first()).toBeVisible();
}

/** The Side content list runs on its made-up sample until phase 32: its states are in the address. */
async function sideListIsDrawn(page: Page): Promise<void> {
  await expect(page.locator("[data-story]").first()).toBeVisible();
}

const sideContent: readonly PageState[] = [
  { name: "Side content", path: "/side-content", drawn: sideListIsDrawn },
  {
    name: "Side content, installed app",
    path: "/side-content",
    drawn: sideListIsDrawn,
    installed: true,
    only: "phone",
  },
  { name: "Side content, covers", path: "/side-content?view=covers", drawn: sideListIsDrawn },
  {
    name: "Side content, compact and sorted",
    path: "/side-content?view=compact&sort=score-desc&together=0",
    drawn: sideListIsDrawn,
    only: "wide",
  },
  { name: "Side content, loading", path: "/side-content?state=loading" },
  { name: "Side content, no stories yet", path: "/side-content?state=empty" },
  { name: "Side content, nothing matches", path: "/side-content?q=zzz" },
  { name: "Side content, failed", path: "/side-content?state=error" },
  { name: "Side content, offline", path: "/side-content?state=offline", drawn: sideListIsDrawn },
  {
    name: "Side content, more filters",
    path: "/side-content?status=completed",
    drawn: sideListIsDrawn,
    open: async (page, phone) => {
      await page.getByRole("button", { name: /More filters/ }).click();
      if (phone) await dialogIsOpen(page);
      else await expect(page.getByRole("button", { name: "Hide filters" })).toBeVisible();
    },
  },
  {
    name: "Side content, a story’s peek",
    path: "/side-content",
    drawn: sideListIsDrawn,
    only: "phone",
    open: async (page) => {
      await page.locator("[data-story] button").first().click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "Side content, the sort sheet",
    path: "/side-content",
    drawn: sideListIsDrawn,
    only: "phone",
    open: async (page) => {
      await page.getByRole("button", { name: "Sort", exact: true }).click();
      await dialogIsOpen(page);
    },
  },
  { name: "Story (stand-in)", path: "/side-content/sample-1" },
  { name: "Add entry (stand-in)", path: "/side-content/new" },
];

export const pageStates: readonly PageState[] = [
  { name: "Home", path: "/", drawn: homeIsDrawn },
  { name: "Home, installed app", path: "/", drawn: homeIsDrawn, installed: true, only: "phone" },
  {
    name: "Log reading",
    path: "/log?volume=7",
    drawn: async (page) => {
      await expect(logPage(page).panel).toBeVisible();
    },
  },
  {
    name: "Log reading, pages typed",
    path: "/log?volume=7",
    drawn: async (page) => {
      await expect(logPage(page).panel).toBeVisible();
    },
    open: async (page) => {
      const { from, to, panel, save } = logPage(page);
      await expect(from).not.toHaveValue("");
      await to.fill(String(Number(await from.inputValue()) + 2));
      await expect(panel).toContainText("3 pages read");
      await expect(save).not.toHaveAttribute("aria-disabled", "true");
    },
  },
  {
    name: "Log reading, installed app",
    path: "/log?volume=7",
    drawn: async (page) => {
      await expect(logPage(page).panel).toBeVisible();
    },
    installed: true,
    only: "phone",
  },
  {
    name: "Log reading, the item picker",
    path: "/log?volume=7",
    drawn: async (page) => {
      await expect(logPage(page).panel).toBeVisible();
    },
    open: async (page) => {
      await page.getByRole("button", { name: "Change" }).click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "Log reading, more options",
    path: "/log?volume=7",
    drawn: async (page) => {
      await expect(logPage(page).panel).toBeVisible();
    },
    open: async (page) => {
      await page.getByRole("button", { name: "More options" }).click();
      await expect(page.getByLabel("Notes")).toBeVisible();
    },
  },
  { name: "Daily Log", path: "/daily-log", drawn: dailyLogIsDrawn },
  {
    name: "Daily Log, a day open",
    path: "/daily-log",
    drawn: dailyLogIsDrawn,
    open: async (page) => {
      await page.locator("button.dl-cell[data-today]").click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "Daily Log, a session open",
    path: "/daily-log",
    drawn: dailyLogIsDrawn,
    open: async (page) => {
      await page.locator("button.dl-row").first().click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "Daily Log, as a table",
    path: "/daily-log",
    drawn: dailyLogIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "View as table" }).click();
      await expect(page.getByRole("table")).toBeVisible();
    },
  },
  { name: "Waiting to send", path: "/waiting" },
  { name: "Account", path: "/account" },
  { name: "Settings", path: "/settings" },
  { name: "What’s new", path: "/whats-new" },
  { name: "Reading (stand-in)", path: "/reading" },
  ...sideContent,
  { name: "Explore (stand-in)", path: "/explore" },
  { name: "Journey (stand-in)", path: "/journey" },
  { name: "Volume (stand-in)", path: "/volumes/7" },
  { name: "Page not found", path: "/no-such-page" },
  { name: "The crash panel", path: "/dev/crash", crash: true },
  {
    name: "The phone menu",
    path: "/",
    drawn: homeIsDrawn,
    only: "phone",
    open: async (page) => {
      await page.getByRole("button", { name: "Menu" }).click();
      await expect(page.getByRole("menu")).toBeVisible();
    },
  },
  { name: "Sign in", path: "/sign-in", signedOut: true },
];

/** Whether a state belongs in this layout. */
export function appliesHere(state: PageState, phone: boolean): boolean {
  return state.only === undefined || (state.only === "phone") === phone;
}

/** Marks the installed-app preview before the page's own script runs (the switch lives in localStorage, shell/prefs.ts). */
export async function pretendInstalled(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.setItem("rezero.installed-preview", "1");
  });
}
