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
  { name: "Side content (stand-in)", path: "/side-content" },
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
