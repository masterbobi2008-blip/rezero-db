// Every page and open state the sweeps (accessibility, hidden values, reflow, focus) visit. A page
// phase adds its own lines here ("from here on, every page phase adds its own flow"): the address,
// how to know it is drawn, and how to open each state worth checking (a picker, a dialog, a menu).
import { expect, type Page } from "@playwright/test";
import {
  answerStoryChapters,
  chaptersAreDrawn,
  made as chaptersMade,
  storyChapters,
  typeProblems,
  volumeChapters,
  volumeChaptersView,
} from "./chapters.ts";
import { dailyLogIsDrawn, homeIsDrawn, logPage, openSection } from "./flows.ts";
import { answerQueue, made as queueMade, queueIsDrawn, queueView } from "./queue.ts";
import { longRankings, noScores } from "./rankings.ts";
import { answerStory, made, storyPath, storyView } from "./story.ts";
import { answerForm, editPath, formView } from "./story-form.ts";
import { journeyView, made as journeyMade } from "./journey.ts";
import { aMerge, charactersView, locationsView, made as namesMade, mergePreview } from "./names.ts";
import { campsView, made as campsMade } from "./camps.ts";
import { guideView, made as guideMade } from "./guide.ts";
import { made as rubricMade, rubricVersionView, rubricView, versions } from "./rubric.ts";
import { made as settingsMade } from "./settings.ts";
import { made as statsMade, statsView } from "./stats.ts";
import { answerVolume, made as volumesMade, volumesView } from "./volumes.ts";

/**
 * Cuts the connection once the page has fetched everything it asks for by itself (the menu's file
 * comes in a quiet moment). Cut earlier, a stylesheet is left half loaded, and the accessibility scan
 * then makes an inline style of its own, which the site's CSP blocks with an error in the console.
 */
async function goOffline(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.context().setOffline(true);
}

export interface PageState {
  /** Said in a failure, so it names the page and the state. */
  name: string;
  path: string;
  /** Set up before the page opens: a stand-in for one of the app's answers. */
  before?: (page: Page) => Promise<unknown>;
  /** A console error this state provokes on purpose. */
  expects?: RegExp;
  /** `open` cuts the connection. */
  offline?: boolean;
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

const sideAnswer = "**/api/v1/views/side-content";

/** The first day's answer: the view with nothing in it. */
const noStories = {
  rubric: { code: "v3", name: "Made-up rubric", status: "current" },
  density: "comfortable",
  stories: [],
  arcs: [],
  statuses: [],
  filters: { placements: [], sources: [], camps: [], characters: [], places: [] },
};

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
  {
    name: "Side content, loading",
    path: "/side-content",
    // An answer that never comes.
    before: (page) => page.route(sideAnswer, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Side content, no stories yet",
    path: "/side-content",
    before: (page) => page.route(sideAnswer, (route) => route.fulfill({ json: noStories })),
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "No side stories yet" })).toBeVisible();
    },
  },
  { name: "Side content, nothing matches", path: "/side-content?q=zzz" },
  {
    name: "Side content, failed",
    path: "/side-content",
    // Not a 500: that is what the guard fails a test for.
    before: (page) => page.route(sideAnswer, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your side stories")).toBeVisible({
        timeout: 30_000,
      });
    },
  },
  {
    name: "Side content, offline",
    path: "/side-content",
    drawn: sideListIsDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
  {
    name: "Side content, choosing a character",
    path: "/side-content",
    drawn: sideListIsDrawn,
    open: async (page, phone) => {
      await page.getByRole("button", { name: /More filters/ }).click();
      if (phone) await dialogIsOpen(page);
      const box = page.getByRole("searchbox", { name: "Character" });
      // The sheet takes the focus as it opens: type only once the box has it.
      await box.click();
      await expect(box).toBeFocused();
      await box.pressSequentially("a");
      await expect(page.getByRole("option").first()).toBeVisible();
    },
  },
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
];

// Rankings (phase 41), on the made-up data; the states it can't show are stood in for.
const rankingsAnswer = "**/api/v1/views/rankings";

async function rankingsAreDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("list", { name: "The podium" })).toBeVisible();
}

const rankings: readonly PageState[] = [
  { name: "Rankings", path: "/rankings", drawn: rankingsAreDrawn },
  {
    name: "Rankings, installed app",
    path: "/rankings",
    drawn: rankingsAreDrawn,
    installed: true,
    only: "phone",
  },
  { name: "Rankings, one arc", path: "/rankings?arc=1", drawn: rankingsAreDrawn },
  {
    name: "Rankings, a shared rank and long names",
    path: "/rankings",
    before: (page) => page.route(rankingsAnswer, (route) => route.fulfill({ json: longRankings })),
    drawn: rankingsAreDrawn,
  },
  {
    name: "Rankings, filters open",
    path: "/rankings",
    drawn: rankingsAreDrawn,
    open: async (page, phone) => {
      await page.getByRole("button", { name: phone ? "Filters" : /More filters/ }).click();
      if (phone) await dialogIsOpen(page);
      await expect(page.getByRole("group", { name: "Camp" })).toBeVisible();
    },
  },
  {
    name: "Rankings, scrolled",
    path: "/rankings",
    drawn: rankingsAreDrawn,
    open: async (page) => {
      await page.evaluate(() => {
        window.scrollTo(0, 1000);
      });
      await expect(page.locator(".rk-slim")).toBeVisible();
    },
  },
  {
    name: "Rankings, nothing matches",
    path: "/rankings?camp=no-such-camp",
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "No stories match" })).toBeVisible();
    },
  },
  {
    name: "Rankings, no scores yet",
    path: "/rankings",
    before: (page) => page.route(rankingsAnswer, (route) => route.fulfill({ json: noScores })),
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "No scored stories yet" })).toBeVisible();
    },
  },
  {
    name: "Rankings, loading",
    path: "/rankings",
    before: (page) => page.route(rankingsAnswer, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Rankings, failed",
    path: "/rankings",
    before: (page) => page.route(rankingsAnswer, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your rankings")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Rankings, offline",
    path: "/rankings",
    drawn: rankingsAreDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

// The Volumes pages (phase 45), on the made-up data; the states it can't show are stood in for.
async function volumesAreDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("navigation", { name: "The shelf" })).toBeVisible();
}

async function openMenu(page: Page): Promise<void> {
  await page.locator(".vl-time .vl-more").first().click();
  await expect(page.getByRole("button", { name: "Move", exact: true })).toBeVisible();
}

const { readingVolumes, volume4, volume5, volume6, volume6Reading, volume7 } = volumesMade;

/** The chapter map editor (phase 47). */
const chapters: readonly PageState[] = [
  { name: "Chapters of a volume", path: volumeChapters, drawn: chaptersAreDrawn },
  {
    name: "Chapters, installed app",
    path: volumeChapters,
    drawn: chaptersAreDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Chapters, two problems",
    path: volumeChapters,
    drawn: chaptersAreDrawn,
    open: typeProblems,
  },
  {
    name: "Chapters, all in one line",
    path: volumeChapters,
    drawn: chaptersAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "All in one line" }).click();
      const line = page.getByRole("textbox", { name: "Start pages in order" });
      await line.fill("1 2 3 4 5 6 7");
      await line.press("Enter");
      await expect(page.getByText(/^7 numbers for 5 parts/)).toBeVisible();
    },
  },
  {
    name: "Chapters, a part's menu",
    path: volumeChapters,
    drawn: chaptersAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "More for Chapter 1" }).click();
      await expect(page.getByRole("button", { name: "Edit name" })).toBeVisible();
    },
  },
  {
    name: "Chapters, editing a name",
    path: volumeChapters,
    drawn: chaptersAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "More for Chapter 1" }).click();
      await page.getByRole("button", { name: "Edit name" }).click();
      await expect(page.getByLabel("Title")).toBeVisible();
    },
  },
  {
    name: "Chapters, leaving",
    path: volumeChapters,
    drawn: chaptersAreDrawn,
    open: async (page) => {
      await page.getByRole("textbox", { name: "Prologue starts on page" }).fill("1");
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
    },
  },
  {
    name: "Chapters, changed on the other device",
    path: volumeChapters,
    before: (page) =>
      page.route("**/api/v1/volumes/5/chapters", (route) =>
        route.fulfill({
          status: 409,
          contentType: "application/problem+json",
          json: {
            type: "urn:made-up",
            title: "Changed",
            status: 409,
            version: "v2",
            rows: chaptersMade.differences,
          },
        }),
      ),
    expects: /status of 409/,
    drawn: chaptersAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Save pages" }).click();
      await dialogIsOpen(page);
    },
  },
  { name: "Chapters, no parts yet", path: "/volumes/4/chapters", drawn: chaptersAreDrawn },
  {
    name: "Chapters of a story, tracking off",
    path: storyChapters,
    before: (page) => answerStoryChapters(page),
    drawn: chaptersAreDrawn,
  },
  {
    name: "Chapters of a story, choosing a book",
    path: storyChapters,
    before: (page) => answerStoryChapters(page),
    drawn: chaptersAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Use parts from a book" }).click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "Chapters, loading",
    path: volumeChapters,
    before: (page) => page.route(volumeChaptersView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Chapters, failed",
    path: volumeChapters,
    before: (page) =>
      page.route(volumeChaptersView, (route) =>
        route.fulfill({
          status: 400,
          contentType: "application/problem+json",
          json: { type: "urn:made-up", title: "Broken", status: 400, errorId: "E-4F9RTA" },
        }),
      ),
    expects: /status of 400/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn’t load these chapters")).toBeVisible();
    },
  },
  {
    name: "Chapters, offline",
    path: volumeChapters,
    drawn: chaptersAreDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

/** Journey (phases 49 and 50), on the made-up data; the states it can't show are stood in for. */
async function journeyIsDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Day [\d,]+ of your journey/);
}
/** Back to the top: a fold that opened moved the page, and a control half under the top bar would be
 * measured as a small one. */
const toTheTop = (page: Page): Promise<void> =>
  page.evaluate(() => {
    window.scrollTo(0, 0);
  });
const journeyShows =
  (view: typeof journeyMade.sampleJourney) =>
  async (page: Page): Promise<void> => {
    await page.route(journeyView, (route) => route.fulfill({ json: view }));
  };

const journey: readonly PageState[] = [
  { name: "Journey", path: "/journey", drawn: journeyIsDrawn },
  {
    name: "Journey, installed app",
    path: "/journey",
    drawn: journeyIsDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Journey, another arc and the table",
    path: "/journey?open=arc-1",
    drawn: journeyIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Everything in numbers" }).click();
      await expect(page.getByRole("table")).toBeVisible();
      await toTheTop(page);
    },
  },
  {
    name: "Journey, a volume open with its day numbers",
    path: "/journey?open=volume-6",
    drawn: async (page) => {
      await expect(page.getByRole("heading", { level: 2, name: "Volume 6" })).toBeVisible();
    },
    open: async (page) => {
      await page.getByRole("button", { name: "Day numbers" }).click();
      await expect(page.getByRole("group", { name: "Which numbering" })).toBeVisible();
      await toTheTop(page);
    },
  },
  {
    name: "Journey, side stories open",
    path: "/journey?open=after-1",
    drawn: async (page) => {
      await expect(
        page.getByRole("heading", { level: 2, name: "Side stories after Volume 1" }),
      ).toBeVisible();
    },
  },
  {
    name: "Journey, a day's window",
    path: "/journey?open=volume-1",
    drawn: journeyIsDrawn,
    open: async (page) => {
      const days = page.getByRole("group", { name: "Days of Volume 1" });
      await days
        .getByRole("button", { name: /\d pages/ })
        .first()
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    name: "Journey, a volume being read",
    path: "/journey",
    before: journeyShows(journeyMade.readingJourney),
    drawn: journeyIsDrawn,
  },
  {
    name: "Journey, in a long break",
    path: "/journey",
    before: journeyShows(journeyMade.breakJourney),
    drawn: journeyIsDrawn,
  },
  {
    name: "Journey, seven arcs",
    path: "/journey",
    before: journeyShows(journeyMade.longJourney),
    drawn: journeyIsDrawn,
  },
  {
    name: "Journey, day 1",
    path: "/journey",
    before: journeyShows(journeyMade.firstDay),
    drawn: journeyIsDrawn,
  },
  {
    name: "Journey, loading",
    path: "/journey",
    before: (page) => page.route(journeyView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Journey, failed",
    path: "/journey",
    before: (page) => page.route(journeyView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your journey")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Journey, offline",
    path: "/journey",
    drawn: journeyIsDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

/** Stats (phase 52), on the made-up data; the states it can't show are stood in for. */
async function statsAreDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/pages? (read|so far)/);
}
const statsShow =
  (view: typeof statsMade.sampleStats) =>
  async (page: Page): Promise<void> => {
    await page.route(statsView, (route) => route.fulfill({ json: view }));
  };

const stats: readonly PageState[] = [
  { name: "Stats", path: "/stats", drawn: statsAreDrawn },
  {
    name: "Stats, installed app",
    path: "/stats",
    drawn: statsAreDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Stats, a week open",
    path: "/stats",
    drawn: statsAreDrawn,
    open: async (page) => {
      await page.getByRole("group", { name: "Weeks" }).getByRole("button").nth(5).click();
      await expect(page.getByRole("heading", { level: 3 })).toBeVisible();
      await toTheTop(page);
    },
  },
  {
    name: "Stats, only side stories",
    path: "/stats?show=side-stories",
    drawn: statsAreDrawn,
  },
  {
    name: "Stats, the total with a book pressed",
    path: "/stats?chart=total&volume=4",
    drawn: async (page) => {
      await expect(page.getByRole("link", { name: "Open Volume 4" })).toBeVisible();
    },
  },
  {
    name: "Stats, a score group open",
    path: "/stats?chart=scores",
    before: statsShow(statsMade.sampleStats),
    drawn: statsAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "6 to 7.99: 9 stories" }).click();
      await expect(page.getByRole("heading", { level: 3, name: "6 to 7.99" })).toBeVisible();
      await toTheTop(page);
    },
  },
  {
    name: "Stats, a chart as a table",
    path: "/stats",
    drawn: statsAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Table" }).click();
      await expect(page.getByRole("table")).toBeVisible();
    },
  },
  {
    name: "Stats, More stats",
    path: "/stats?more=open",
    // The made-up stories still to read have no score yet.
    before: statsShow(statsMade.sampleStats),
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "Best stories still to read" })).toBeVisible();
    },
  },
  {
    name: "Stats, forty weeks",
    path: "/stats",
    before: statsShow(statsMade.longStats),
    drawn: async (page) => {
      await expect(page.getByRole("slider", { name: "Weeks shown" })).toBeVisible();
    },
  },
  {
    name: "Stats, forty weeks, the total",
    path: "/stats?chart=total",
    before: statsShow(statsMade.longStats),
    drawn: async (page) => {
      await expect(page.getByRole("group", { name: "Finished volumes" })).toBeVisible();
    },
  },
  {
    name: "Stats, no scores yet",
    path: "/stats?chart=scores",
    before: statsShow(statsMade.unscoredStats),
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "No scores yet" })).toBeVisible();
    },
  },
  {
    name: "Stats, day 1",
    path: "/stats",
    before: statsShow(statsMade.firstStats),
    drawn: statsAreDrawn,
  },
  {
    name: "Stats, loading",
    path: "/stats",
    before: (page) => page.route(statsView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Stats, failed",
    path: "/stats",
    before: (page) => page.route(statsView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your stats")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Stats, offline",
    path: "/stats",
    drawn: statsAreDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

/** Characters (phase 54), on the made-up data; the full size and the states are stood in for. */
async function charactersAreDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/met so far$/);
}
const charactersShow =
  (view: ReturnType<typeof namesMade.namesView>) =>
  async (page: Page): Promise<void> => {
    await page.route(charactersView, (route) => route.fulfill({ json: view }));
  };
const wholeCrowd = charactersShow(namesMade.namesView());
/** Opens one from its plate: the panel, or the sheet. */
async function openCharacter(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: new RegExp(`^${name}, `) }).click();
  await expect(page.getByRole("button", { name: `Tidy up ${name}`, exact: true })).toBeVisible();
}
async function tidy(page: Page, button: string, item: string | RegExp): Promise<void> {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
  await dialogIsOpen(page);
}

const characters: readonly PageState[] = [
  { name: "Characters", path: "/characters", drawn: charactersAreDrawn },
  {
    name: "Characters, installed app",
    path: "/characters",
    before: wholeCrowd,
    drawn: charactersAreDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Characters, one open",
    path: "/characters",
    before: wholeCrowd,
    drawn: charactersAreDrawn,
    open: (page) => openCharacter(page, "Alder"),
  },
  {
    name: "Characters, one in no side story",
    path: "/characters",
    before: wholeCrowd,
    drawn: charactersAreDrawn,
    open: (page) => openCharacter(page, "Maren"),
  },
  {
    name: "Characters, found by another name",
    path: "/characters?q=wren",
    before: wholeCrowd,
    drawn: charactersAreDrawn,
  },
  {
    name: "Characters, no match",
    path: "/characters?q=zzz",
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "No characters match" })).toBeVisible();
    },
  },
  {
    name: "Characters, by average",
    path: "/characters?sort=average",
    before: wholeCrowd,
    drawn: charactersAreDrawn,
  },
  {
    name: "Characters, the sort menu",
    path: "/characters",
    drawn: charactersAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: /^Sorted by/ }).click();
      await expect(page.getByRole("menu")).toBeVisible();
    },
  },
  {
    name: "Characters, renaming",
    path: "/characters",
    before: wholeCrowd,
    drawn: charactersAreDrawn,
    open: async (page) => {
      await openCharacter(page, "Alder");
      await tidy(page, "Tidy up Alder", "Rename");
    },
  },
  {
    name: "Characters, a merge shown",
    path: "/characters",
    before: async (page) => {
      await charactersShow(namesMade.namesView(namesMade.withMistake))(page);
      await page.route(mergePreview, (route) => route.fulfill({ json: aMerge }));
    },
    drawn: charactersAreDrawn,
    open: async (page) => {
      await openCharacter(page, "Alder Wrenn");
      await tidy(page, "Tidy up Alder Wrenn", "Merge with someone");
      await page.getByRole("searchbox", { name: "Who are they really?" }).fill("Alder");
      await page.getByRole("option", { name: "Alder", exact: true }).click();
      await page.getByRole("button", { name: "Show the merge" }).click();
      await expect(page.getByText("This can’t be undone.")).toBeVisible();
    },
  },
  {
    name: "Characters, adding",
    path: "/characters",
    drawn: charactersAreDrawn,
    open: (page) => tidy(page, "Tidy up", "Add character"),
  },
  {
    name: "Characters, hidden by him",
    path: "/characters",
    before: wholeCrowd,
    drawn: charactersAreDrawn,
    open: (page) => tidy(page, "Tidy up", /^Hidden by you/),
  },
  {
    name: "Characters, day 1",
    path: "/characters",
    before: charactersShow(namesMade.namesView(namesMade.dayOne)),
    drawn: charactersAreDrawn,
  },
  {
    name: "Characters, loading",
    path: "/characters",
    before: (page) => page.route(charactersView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Characters, failed",
    path: "/characters",
    before: (page) => page.route(charactersView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your characters")).toBeVisible({
        timeout: 30_000,
      });
    },
  },
  {
    name: "Characters, offline",
    path: "/characters",
    drawn: charactersAreDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

/** Locations (phase 56): what differs from Characters. */
async function locationsAreDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/seen so far$/);
}
const everyPlace = async (page: Page): Promise<void> => {
  await page.route(locationsView, (route) => route.fulfill({ json: namesMade.placesView() }));
};

const locations: readonly PageState[] = [
  { name: "Locations", path: "/locations", drawn: locationsAreDrawn },
  {
    name: "Locations, all of them",
    path: "/locations",
    before: everyPlace,
    drawn: locationsAreDrawn,
  },
  {
    name: "Locations, installed app",
    path: "/locations",
    before: everyPlace,
    drawn: locationsAreDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Locations, one open",
    path: "/locations",
    before: everyPlace,
    drawn: locationsAreDrawn,
    open: (page) => openCharacter(page, "Harbour Town"),
  },
  {
    name: "Locations, by first seen",
    path: "/locations?sort=met",
    before: everyPlace,
    drawn: locationsAreDrawn,
  },
  {
    name: "Locations, found by another name",
    path: "/locations?q=old",
    before: everyPlace,
    drawn: locationsAreDrawn,
  },
  {
    name: "Locations, adding",
    path: "/locations",
    drawn: locationsAreDrawn,
    open: (page) => tidy(page, "Tidy up", "Add place"),
  },
  {
    name: "Locations, day 1",
    path: "/locations",
    before: (page) =>
      page.route(locationsView, (route) =>
        route.fulfill({ json: namesMade.placesView(namesMade.placesDayOne) }),
      ),
    drawn: locationsAreDrawn,
  },
  {
    name: "Locations, loading",
    path: "/locations",
    before: (page) => page.route(locationsView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Locations, failed",
    path: "/locations",
    before: (page) => page.route(locationsView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your places")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Locations, offline",
    path: "/locations",
    drawn: locationsAreDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

/** Camps (phase 58): the shelves, one opened, and the rare shapes. */
async function campsAreDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name: "Camps" })).toBeVisible();
  await expect(page.locator(".cm-shelf").first()).toBeVisible();
}
const campsShow =
  (view: ReturnType<typeof campsMade.campsView>) =>
  async (page: Page): Promise<void> => {
    await page.route(campsView, (route) => route.fulfill({ json: view }));
  };
const openCamp = async (page: Page, name: string): Promise<void> => {
  await page.getByRole("button", { name: new RegExp(`^${name}, `) }).click();
  await expect(
    page.getByRole("region", { name }).or(page.getByRole("dialog", { name })),
  ).toBeVisible();
};

const camps: readonly PageState[] = [
  { name: "Camps", path: "/camps", drawn: campsAreDrawn },
  {
    name: "Camps, all of them",
    path: "/camps",
    before: campsShow(campsMade.campsView()),
    drawn: campsAreDrawn,
  },
  {
    name: "Camps, installed app",
    path: "/camps",
    before: campsShow(campsMade.campsView()),
    drawn: campsAreDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Camps, one open",
    path: "/camps",
    before: campsShow(campsMade.campsView()),
    drawn: campsAreDrawn,
    open: (page) => openCamp(page, "Camp Lantern"),
  },
  {
    name: "Camps, without a camp open",
    path: "/camps?stories=all",
    before: campsShow(campsMade.campsView()),
    drawn: campsAreDrawn,
    open: (page) => openCamp(page, "No camp yet"),
  },
  {
    name: "Camps, one without stories",
    path: "/camps",
    before: campsShow(
      campsMade.campsView(
        [
          ["Camp Lantern", 3, 2, 1],
          ["Camp Heron", 0, 0, 0],
        ],
        [],
      ),
    ),
    drawn: campsAreDrawn,
  },
  {
    name: "Camps, none set",
    path: "/camps",
    before: campsShow(campsMade.noCampsView()),
    drawn: campsAreDrawn,
  },
  {
    name: "Camps, no stories",
    path: "/camps",
    before: campsShow(campsMade.nothingYet),
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "No side stories yet" })).toBeVisible();
    },
  },
  {
    name: "Camps, loading",
    path: "/camps",
    before: (page) => page.route(campsView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Camps, failed",
    path: "/camps",
    before: (page) => page.route(campsView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your camps")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Camps, offline",
    path: "/camps",
    drawn: campsAreDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

/** How it's calculated (phase 65): the topics, the search, the phone's sheet, the plate. */
async function guideIsDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name: "How it’s calculated" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Pace" })).toBeVisible();
}
const guideShow =
  (view: typeof guideMade.guideView) =>
  async (page: Page): Promise<void> => {
    await page.route(guideView, (route) => route.fulfill({ json: view }));
  };
/** The search field: at the side, or in the phone's sheet. */
async function searchTopics(page: Page, words: string): Promise<void> {
  const button = page.getByRole("button", { name: /^Topics: / });
  if (await button.isVisible()) await button.click();
  await page.getByRole("searchbox", { name: "Search the topics" }).fill(words);
}

const guide: readonly PageState[] = [
  { name: "How it's calculated", path: "/guide", drawn: guideIsDrawn },
  {
    name: "How it's calculated, the Google Sheet",
    path: "/guide#sheet",
    before: guideShow(guideMade.guideView),
    drawn: guideIsDrawn,
  },
  {
    name: "How it's calculated, every example",
    path: "/guide",
    before: guideShow(guideMade.guideView),
    drawn: guideIsDrawn,
  },
  {
    name: "How it's calculated, installed app",
    path: "/guide#home-and-stats",
    before: guideShow(guideMade.guideView),
    drawn: guideIsDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "How it's calculated, the topics open",
    path: "/guide",
    drawn: guideIsDrawn,
    only: "phone",
    open: async (page) => {
      await page.getByRole("button", { name: /^Topics: / }).click();
      await expect(page.getByRole("dialog", { name: "Topics" })).toBeVisible();
    },
  },
  {
    name: "How it's calculated, searching",
    path: "/guide",
    drawn: guideIsDrawn,
    open: async (page) => {
      await searchTopics(page, "rest day");
      await expect(page.locator(".gd-results li")).not.toHaveCount(0);
    },
  },
  {
    name: "How it's calculated, nothing found",
    path: "/guide",
    drawn: guideIsDrawn,
    open: async (page) => {
      await searchTopics(page, "dragon fruit");
      await expect(page.locator(".gd-nothing")).toBeVisible();
    },
  },
  {
    // The other topics are faint until the first movement, on purpose (the picks, "Colours"), so
    // the page is looked at after it; flows/guide.spec.ts holds that it ends.
    name: "How it's calculated, come from an info icon",
    path: "/guide?from=stats#pace",
    before: guideShow(guideMade.guideView),
    drawn: guideIsDrawn,
    open: async (page) => {
      await expect(page.getByRole("button", { name: "Back to Stats" })).toBeVisible();
      await page.keyboard.press("Shift");
      await expect(page.locator(".gd-topic").first()).toHaveCSS("opacity", "1");
    },
  },
  {
    name: "How it's calculated, day 1",
    path: "/guide",
    before: guideShow(guideMade.dayOne),
    drawn: guideIsDrawn,
  },
  {
    name: "How it's calculated, nothing logged yet",
    path: "/guide",
    before: guideShow(guideMade.nothingYet),
    drawn: guideIsDrawn,
  },
  {
    name: "How it's calculated, loading",
    path: "/guide",
    before: (page) => page.route(guideView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "How it's calculated, failed",
    path: "/guide",
    before: (page) => page.route(guideView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load this page")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "How it's calculated, offline",
    path: "/guide",
    drawn: guideIsDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

/** The info icons on the other pages (phase 66): each one's bubble open, on its own numbers. */
const infoIcon = (page: string, path: string, icon: string): PageState => ({
  name: `${page}, an info icon's bubble`,
  path,
  drawn: async (p) => {
    await expect(p.getByRole("button", { name: icon }).first()).toBeVisible();
  },
  open: async (p) => {
    await p.getByRole("button", { name: icon }).first().click();
    await expect(p.getByRole("link", { name: "Read more" })).toBeFocused();
  },
});
/** A story's two, with what the server would say in them. */
const ratedStory: typeof made.errand = {
  ...made.errand,
  rating: made.errand.rating && {
    ...made.errand.rating,
    info: {
      topic: "scores",
      name: "Scores",
      label: "How the score is calculated",
      line: "3.375 + 1.20 + 0.30 + 0.20 = 5.075",
      sentence:
        "The highest counts five times, the middle one twice and the lowest once, and the sum is divided by 4.",
    },
  },
  others: made.errand.others.map((other) => ({
    ...other,
    info: {
      topic: "shift",
      name: "Older versions, Shift and Drafts",
      label: "How the Shift is calculated",
      line: "5.075 − 4.6 = 0.475, shown as ▲ 0.48",
      sentence: "It’s worked out from the exact scores and rounded only at the end.",
    },
  })),
};
const storyIcon = (name: string, icon: string): PageState => ({
  ...infoIcon(name, `${storyPath}?tab=rating`, icon),
  before: (page) => answerStory(page, ratedStory),
});
const infoIcons: readonly PageState[] = [
  infoIcon("Home", "/", "How the journey day is calculated"),
  infoIcon("Daily Log", "/daily-log", "How the last 7 days are calculated"),
  infoIcon("Stats", "/stats", "How your pace is calculated"),
  infoIcon("Stats, at its figures", "/stats", "How your reading days are calculated"),
  infoIcon("Reading Queue", "/queue", "How the finish date is calculated"),
  infoIcon("Journey", "/journey", "How this arc’s days are calculated"),
  infoIcon("A volume", "/volumes/6", "How the days read are calculated"),
  infoIcon("A volume, after it", "/volumes/6", "How a side story gets its volume"),
  storyIcon("A story's score", "How the score is calculated"),
  storyIcon("A story's Shift", "How the Shift is calculated"),
];

/** Rubric (phase 60): the rules, a story in them, the parts, the scoring, the versions. */
async function rubricIsDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name: /^Rubric: / })).toBeVisible();
  await expect(page.getByRole("tab", { selected: true })).toBeVisible();
}
async function addDraftIsDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1, name: "Add Draft" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Code" })).toBeVisible();
}
const rubricShow =
  (view: typeof rubricMade.sampleRubric) =>
  async (page: Page): Promise<void> => {
    await page.route(rubricView, (route) => route.fulfill({ json: view }));
  };

const rubric: readonly PageState[] = [
  { name: "Rubric", path: "/rubric", drawn: rubricIsDrawn },
  {
    name: "Rubric, installed app",
    path: "/rubric",
    drawn: rubricIsDrawn,
    installed: true,
    only: "phone",
  },
  ...(
    [
      ["a part open", "?part=character"],
      ["a story and Craft open", "?story=story-2&part=craft"],
      ["a story at 10.00", "?story=story-1"],
      ["your scoring", "?show=scoring&more=open"],
      ["versions", "?show=versions"],
    ] as const
  ).map(([name, search]) => ({
    name: `Rubric, ${name}`,
    path: `/rubric${search}`,
    before: rubricShow(rubricMade.sampleRubric),
    drawn: rubricIsDrawn,
  })),
  {
    name: "Rubric, choosing a story",
    path: "/rubric?story=story-2",
    before: rubricShow(rubricMade.sampleRubric),
    drawn: rubricIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: /Choose another$/ }).click();
      await expect(page.getByRole("dialog", { name: "Choose a story" })).toBeVisible();
    },
  },
  // The saves (phase 61): each state up to the press that would save.
  ...(["part=character", "part=craft"] as const).map((part) => ({
    name: `Rubric, editing a part (${part.replace("part=", "")})`,
    path: `/rubric?${part}&edit=yes`,
    before: rubricShow(rubricMade.sampleRubric),
    drawn: rubricIsDrawn,
  })),
  {
    name: "Rubric, a part changed on another device",
    path: "/rubric?part=character&edit=yes",
    before: async (page) => {
      await rubricShow(rubricMade.sampleRubric)(page);
      await page.route("**/api/v1/rubric/versions/v3/parts/character", (route) =>
        route.fulfill({
          status: 409,
          json: {
            type: "about:blank",
            title: "Character was changed on another device.",
            status: 409,
            stamp: "newer",
          },
        }),
      );
    },
    expects: /status of 409/,
    drawn: rubricIsDrawn,
    open: async (page) => {
      await page.getByRole("textbox", { name: "Note" }).fill("A made-up note");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByRole("button", { name: "Save mine instead" })).toBeVisible();
    },
  },
  {
    name: "Rubric, unsaved changes",
    path: "/rubric?part=character&edit=yes",
    before: rubricShow(rubricMade.sampleRubric),
    drawn: rubricIsDrawn,
    open: async (page) => {
      await page.getByRole("textbox", { name: "Note" }).fill("A made-up note");
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("dialog", { name: "You have unsaved changes" })).toBeVisible();
    },
  },
  {
    name: "Rubric, adding a reason",
    path: "/rubric?show=scoring",
    before: rubricShow(rubricMade.sampleRubric),
    drawn: rubricIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Add reason" }).click();
      await expect(page.getByRole("textbox", { name: "Why has it no score?" })).toBeVisible();
    },
  },
  {
    name: "Rubric, a version's three dots",
    path: "/rubric?show=versions",
    before: rubricShow(rubricMade.sampleRubric),
    drawn: rubricIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "More for v4" }).click();
      await expect(page.getByRole("menuitem", { name: "Delete Draft" })).toBeVisible();
    },
  },
  ...(
    [
      ["renaming", "Rename", "Rename v4"],
      ["making a Draft Current", "Make Current", "Make v4 Current?"],
      ["deleting a Draft", "Delete Draft", "Delete v4 and its 3 ratings?"],
    ] as const
  ).map(([name, item, title]) => ({
    name: `Rubric, ${name}`,
    path: "/rubric?show=versions",
    before: rubricShow(rubricMade.sampleRubric),
    drawn: rubricIsDrawn,
    open: async (page: Page) => {
      await page.getByRole("button", { name: "More for v4" }).click();
      await page.getByRole("menuitem", { name: item }).click();
      await expect(page.getByRole("dialog", { name: title })).toBeVisible();
    },
  })),
  {
    name: "Add Draft, like v3",
    path: "/rubric/new",
    before: rubricShow(rubricMade.sampleRubric),
    drawn: addDraftIsDrawn,
  },
  {
    name: "Add Draft, a sum",
    path: "/rubric/new",
    before: rubricShow(rubricMade.sampleRubric),
    drawn: addDraftIsDrawn,
    open: async (page) => {
      await page.getByText("The sum of the parts").click();
      await page.getByRole("textbox", { name: "Part 1", exact: true }).fill("Mood");
      await expect(page.getByText("Score = Mood")).toBeVisible();
    },
  },
  {
    name: "Rubric, a sum as the Current one",
    path: "/rubric?story=story-2&part=character",
    before: rubricShow(rubricMade.summed),
    drawn: rubricIsDrawn,
  },
  {
    name: "Rubric, no ratings",
    path: "/rubric?show=scoring",
    before: rubricShow(rubricMade.unrated),
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "No ratings yet" })).toBeVisible();
    },
  },
  {
    name: "Rubric, loading",
    path: "/rubric",
    before: (page) => page.route(rubricView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Rubric, failed",
    path: "/rubric",
    before: (page) => page.route(rubricView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your rubric")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Rubric, offline",
    path: "/rubric",
    drawn: rubricIsDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

/** The page of one version (phase 63): what it did to every score, and a Draft in the making. */
async function versionIsDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: "Rubric", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Score = / })).toBeVisible();
}
const versionShow =
  (view: typeof versions.archived) =>
  async (page: Page): Promise<void> => {
    await page.route(rubricVersionView, (route) => route.fulfill({ json: view }));
  };
const upStory = versions.archived.groups[0]?.stories[0];
const draftStory = versions.draft.cards[0];

const rubricVersion: readonly PageState[] = [
  // What the made-up data really gives; the rest are stand-ins.
  { name: "Rubric version", path: "/rubric/v2", drawn: versionIsDrawn },
  {
    name: "Rubric version, installed app",
    path: "/rubric/v2",
    drawn: versionIsDrawn,
    installed: true,
    only: "phone",
  },
  ...(
    [
      ["what went down", versions.archived, "v2?show=down"],
      ["a story open", versions.archived, `v2?story=${upStory?.id ?? ""}`],
      ["the formula and a part open", versions.archived, "v2?formula=open&part=delivery"],
      ["nothing rated", versions.unratedArchived, "v2"],
      ["a Draft", versions.draft, "v4"],
      ["a Draft's story open", versions.draft, `v4?story=${draftStory?.id ?? ""}`],
      ["editing a Draft's part", versions.draft, "v4?formula=open&part=character&edit=yes"],
      ["a Draft with none", versions.unratedDraft, "v5"],
      ["a Draft with many", versions.manyRated, "v4"],
    ] as const
  ).map(([name, view, path]) => ({
    name: `Rubric version, ${name}`,
    path: `/rubric/${path}`,
    before: versionShow(view),
    // With a sheet open the page behind it is hidden from the roles.
    drawn: path.includes("story=")
      ? async (page: Page) => {
          await expect(page.getByRole("link", { name: "Open the story" })).toBeVisible();
        }
      : versionIsDrawn,
  })),
  {
    name: "Rubric version, without a Shift",
    path: "/rubric/v2",
    before: versionShow(versions.archived),
    drawn: versionIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "1 story without a Shift" }).click();
      await expect(page.getByText("Not rated with v3")).toBeVisible();
    },
  },
  {
    name: "Rubric version, making a Draft Current",
    path: "/rubric/v4",
    before: versionShow(versions.draft),
    drawn: versionIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Make v4 Current" }).click();
      await expect(page.getByRole("dialog", { name: "Make v4 Current?" })).toBeVisible();
    },
  },
  {
    name: "Rubric version, loading",
    path: "/rubric/v2",
    before: (page) => page.route(rubricVersionView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Rubric version, failed",
    path: "/rubric/v2",
    before: (page) => page.route(rubricVersionView, (route) => route.abort()),
    offline: true,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load this version")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Rubric version, offline",
    path: "/rubric/v2",
    drawn: versionIsDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

const volumes: readonly PageState[] = [
  { name: "Volumes", path: "/volumes", drawn: volumesAreDrawn },
  {
    name: "Volumes, installed app",
    path: "/volumes",
    drawn: volumesAreDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Volumes, one being read, every arc open",
    path: "/volumes",
    before: (page) => page.route(volumesView, (route) => route.fulfill({ json: readingVolumes })),
    drawn: volumesAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: /^Arc 2/ }).click();
      await page.getByRole("button", { name: /^Arcs 4 to 7/ }).click();
      await expect(page.getByRole("list", { name: "Arc 5" }).last()).toBeVisible();
    },
  },
  {
    name: "Volumes, loading",
    path: "/volumes",
    before: (page) => page.route(volumesView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Volumes, failed",
    path: "/volumes",
    before: (page) => page.route(volumesView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your volumes")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Volumes, offline",
    path: "/volumes",
    drawn: volumesAreDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
  { name: "A finished volume", path: "/volumes/6", drawn: volumesAreDrawn },
  {
    name: "A finished volume, more details",
    path: "/volumes/6",
    before: (page) => answerVolume(page, volume6),
    drawn: volumesAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: /^More details/ }).click();
      await expect(page.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
    },
  },
  {
    name: "A volume's form",
    path: "/volumes/6",
    before: (page) => answerVolume(page, volume6),
    drawn: volumesAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: /^More details/ }).click();
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "A volume, a story's menu",
    path: "/volumes/6",
    before: (page) => answerVolume(page, volume6),
    drawn: volumesAreDrawn,
    open: openMenu,
  },
  {
    name: "A volume, changing its cover",
    path: "/volumes/6",
    before: (page) =>
      answerVolume(page, { ...volume6, cover: { shown: true, image: "/icons/icon-192.png" } }),
    drawn: volumesAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "More for Volume 6" }).click();
      await page.getByRole("button", { name: "Change cover" }).click();
      await expect(page.getByRole("button", { name: "Remove cover" })).toBeVisible();
    },
  },
  {
    name: "A volume, moving a story",
    path: "/volumes/6",
    before: (page) => answerVolume(page, volume6),
    drawn: volumesAreDrawn,
    open: async (page) => {
      await openMenu(page);
      await page.getByRole("button", { name: "Move", exact: true }).click();
      await expect(page.getByRole("button", { name: "After Volume 1", exact: true })).toBeVisible();
    },
  },
  {
    name: "A volume, adding a story",
    path: "/volumes/6",
    before: (page) => answerVolume(page, volume6),
    drawn: volumesAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Add a story" }).click();
      await page.getByRole("searchbox", { name: "Search your stories" }).fill("the");
      await expect(page.locator(".vl-found").first()).toBeVisible();
    },
  },
  {
    name: "The volume being read",
    path: "/volumes/6",
    before: (page) => answerVolume(page, volume6Reading),
    drawn: volumesAreDrawn,
  },
  {
    name: "A volume, scrolled",
    path: "/volumes/6",
    before: (page) => answerVolume(page, volume6Reading),
    drawn: volumesAreDrawn,
    open: async (page) => {
      await page.evaluate(() => {
        window.scrollTo(0, 1000);
      });
      await expect(page.locator(".vl-slim")).toBeVisible();
    },
  },
  {
    name: "A volume, no chapter pages",
    path: "/volumes/5",
    before: (page) => answerVolume(page, volume5),
    drawn: volumesAreDrawn,
  },
  {
    name: "A volume, no chapters and no stories",
    path: "/volumes/4",
    before: (page) => answerVolume(page, volume4),
    drawn: volumesAreDrawn,
  },
  {
    name: "The next volume",
    path: "/volumes/7",
    before: (page) => answerVolume(page, volume7),
    drawn: volumesAreDrawn,
  },
  { name: "A volume not reached", path: "/volumes/19", drawn: volumesAreDrawn },
  {
    name: "A volume, offline",
    path: "/volumes/6",
    drawn: volumesAreDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

// The Reading Queue (phase 43), on the made-up data; the states it can't show are stood in for.
const planned = "A Map Without Names";

async function openPlanned(page: Page): Promise<void> {
  await page.getByRole("button", { name: planned, exact: true }).click();
  await expect(page.getByText(queueMade.map.line)).toBeVisible();
}

// Far enough for the slim bar, with every row clear of it: a button half under the top bar's own
// links would count as too small, and there it is only on its way out of sight.
async function scrollTheQueue(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.scrollTo(0, 400);
  });
}

const queue: readonly PageState[] = [
  { name: "Reading Queue", path: "/queue", drawn: queueIsDrawn },
  {
    name: "Reading Queue, installed app",
    path: "/queue",
    drawn: queueIsDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Reading Queue, a row opened",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.sampleQueue),
    drawn: queueIsDrawn,
    open: openPlanned,
  },
  {
    name: "Reading Queue, the books of Move to…",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.sampleQueue),
    drawn: queueIsDrawn,
    only: "wide",
    open: async (page) => {
      await openPlanned(page);
      await page.getByRole("button", { name: `Move to…, ${planned}` }).click();
      await expect(page.getByRole("button", { name: /Next.*24 Dec/ })).toBeVisible();
    },
  },
  {
    name: "Reading Queue, the phone's move mode",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.sampleQueue),
    drawn: queueIsDrawn,
    only: "phone",
    open: async (page) => {
      await openPlanned(page);
      await page.getByRole("button", { name: `Move ${planned}`, exact: true }).click();
      await expect(page.getByRole("button", { name: "Done", exact: true })).toBeVisible();
    },
  },
  {
    name: "Reading Queue, after a move",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.movedQueue),
    drawn: async (page) => {
      await expect(page.getByText("21 days earlier")).toBeVisible();
    },
  },
  {
    name: "Reading Queue, adding",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.sampleQueue),
    drawn: queueIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Add after Volume 6", exact: true }).click();
      await expect(page.getByText("also joins your list")).toBeVisible();
    },
  },
  {
    name: "Reading Queue, trying a pace",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.sampleQueue),
    drawn: queueIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "at 13.0 pages a day (measured)" }).click();
      await expect(page.getByRole("button", { name: "Save 20 a day" })).toBeVisible();
    },
  },
  {
    name: "Reading Queue, a book on the shelf opened",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.sampleQueue),
    drawn: queueIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "Volume 6, 4 items" }).click();
      await expect(page.getByRole("list", { name: "Volume 6" })).toBeVisible();
      await scrollTheQueue(page);
    },
  },
  {
    name: "Reading Queue, pages unknown and Up first",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.unknownPages),
    drawn: queueIsDrawn,
  },
  {
    name: "Reading Queue, almost everything read",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.almostRead),
  },
  {
    name: "Reading Queue, empty",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.emptyQueue),
    drawn: async (page) => {
      await expect(page.getByRole("button", { name: "Add to queue" })).toBeVisible();
    },
  },
  {
    name: "Reading Queue, scrolled",
    path: "/queue",
    before: (page) => answerQueue(page, queueMade.sampleQueue),
    drawn: queueIsDrawn,
    open: async (page) => {
      await scrollTheQueue(page);
      await expect(page.locator(".rq-slim-title")).toBeVisible();
    },
  },
  {
    name: "Reading Queue, loading",
    path: "/queue",
    before: (page) => page.route(queueView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Reading Queue, failed",
    path: "/queue",
    before: (page) => page.route(queueView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn't load your queue")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Reading Queue, offline",
    path: "/queue",
    drawn: queueIsDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/).first()).toBeVisible();
    },
  },
];

// Add entry and Edit story (phase 36): the form on the made-up data's own choices; the story
// being edited is stood in for (support/story-form.ts).
async function formIsDrawn(page: Page): Promise<void> {
  await expect(page.locator(".sf-title .sf-name, .sf-message").first()).toBeVisible();
}

const editState = (name: string): PageState => ({
  name: `Edit story, ${name}`,
  path: editPath,
  before: answerForm,
  drawn: formIsDrawn,
});

const storyForm: readonly PageState[] = [
  { name: "Add entry", path: "/side-content/new", drawn: formIsDrawn },
  {
    name: "Add entry, installed app",
    path: "/side-content/new",
    drawn: formIsDrawn,
    installed: true,
    only: "phone",
  },
  {
    name: "Add entry, problems",
    path: "/side-content/new",
    // Pressed before the check has answered, the save is refused and lists the same problems.
    expects: /status of 422/,
    drawn: formIsDrawn,
    open: async (page) => {
      // Saved until the server's check has answered and the list is there.
      await expect(async () => {
        await page.getByRole("button", { name: "Add entry" }).click();
        await expect(page.locator("#sf-problems")).toBeVisible({ timeout: 1000 });
      }).toPass();
    },
  },
  {
    name: "Add entry, the library's suggestions",
    path: "/side-content/new",
    drawn: formIsDrawn,
    open: async (page) => {
      await page.getByRole("textbox", { name: "Name" }).pressSequentially("lamps");
      await expect(page.getByRole("listbox", { name: "In your library" })).toBeVisible();
      await page.keyboard.press("ArrowDown");
    },
  },
  {
    name: "Add entry, filled from the library",
    path: "/side-content/new",
    drawn: formIsDrawn,
    open: async (page) => {
      await page.getByRole("textbox", { name: "Name" }).pressSequentially("lamps");
      await page
        .getByRole("option", { name: /Lamps on the Weir/ })
        .first()
        .click();
      await expect(page.getByText("Filled in from your library", { exact: true })).toBeVisible();
    },
  },
  editState("to confirm"),
  {
    ...editState("more details"),
    open: async (page) => {
      await page.getByRole("button", { name: /More details/ }).click();
      await expect(page.getByText("When it happens", { exact: true })).toBeVisible();
    },
  },
  {
    ...editState("choosing an arc"),
    open: async (page, phone) => {
      await page.locator("#sf-arc").click();
      if (phone) await dialogIsOpen(page);
      else await expect(page.getByRole("option").first()).toBeVisible();
    },
  },
  {
    ...editState("leaving with changes"),
    open: async (page) => {
      await page.getByRole("textbox", { name: "Pages" }).fill("12");
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
    },
  },
  {
    name: "Edit story, loading",
    path: editPath,
    before: (page) => page.route(formView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Edit story, not found",
    path: editPath,
    before: (page) => page.route(formView, (route) => route.fulfill({ status: 404, json: {} })),
    expects: /status of 404/,
  },
];

// The Story page (phase 34): the API's answer is stood in for, one made-up story per state
// (support/story.ts), and one story comes from the made-up data as it is.
async function storyIsDrawn(page: Page): Promise<void> {
  await expect(page.locator(".st-title, .st-message").first()).toBeVisible();
}

const storyState = (name: string, of: keyof typeof made, tab = ""): PageState => ({
  name: `Story, ${name}`,
  path: `${storyPath}${tab === "" ? "" : `?tab=${tab}`}`,
  before: (page) => answerStory(page, made[of] as typeof made.lantern),
  drawn: storyIsDrawn,
});

const story: readonly PageState[] = [
  {
    name: "Story, from the made-up data",
    path: "/side-content?view=covers",
    drawn: sideListIsDrawn,
    open: async (page) => {
      await page.locator("[data-story]").first().getByRole("link").click();
      await storyIsDrawn(page);
    },
  },
  storyState("being read", "lantern"),
  { ...storyState("installed app", "lantern"), installed: true, only: "phone" },
  { ...storyState("rating tab", "lantern", "rating"), only: "phone" },
  { ...storyState("about tab", "lantern", "about"), only: "phone" },
  storyState("from the library", "fromLibrary"),
  { ...storyState("from the library, about tab", "fromLibrary", "about"), only: "phone" },
  storyState("completed", "errand"),
  storyState("never read", "ending"),
  storyState("rated, not read", "lighthouse"),
  storyState("long title", "longTitle"),
  storyState("thirty sessions", "thirtySessions"),
  storyState("every chapter title", "allTitles"),
  storyState("pages to fill", "pagesToFill"),
  storyState("chapter problem", "chapterProblem"),
  storyState("no chapters", "noChapters"),
  storyState("partly rated", "partlyRated"),
  storyState("not rated", "notRated"),
  storyState("twenty people", "twentyPeople"),
  {
    name: "Story, loading",
    path: storyPath,
    before: (page) => page.route(storyView, () => new Promise<void>(() => undefined)),
  },
  {
    name: "Story, not found",
    path: storyPath,
    before: (page) => page.route(storyView, (route) => route.fulfill({ status: 404, json: {} })),
    expects: /status of 404/,
  },
  {
    // Any answer but a 404 is "couldn't load"; a 500 would count as a server error in the guard.
    name: "Story, failed",
    path: storyPath,
    before: (page) =>
      page.route(storyView, (route) =>
        route.fulfill({ status: 400, json: { errorId: "E-4F9RTA" } }),
      ),
    expects: /status of 400/,
  },
  {
    name: "Story, no copy on this device",
    path: storyPath,
    before: (page) => page.route(storyView, (route) => route.abort()),
    offline: true,
  },
  {
    ...storyState("offline", "lantern"),
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/You’re offline/)).toBeVisible();
    },
  },
  {
    ...storyState("confirming failed", "lantern"),
    offline: true,
    open: async (page) => {
      await page.route("**/api/v1/side-stories/sample-1/confirm", (route) => route.abort());
      await page.getByRole("button", { name: "Confirm entry" }).click();
      await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    },
  },
  {
    ...storyState("the whole note", "longNote", "about"),
    open: async (page) => {
      await page.getByRole("button", { name: "Show the whole note" }).click();
      // Scanned from the top, where the floating confirm bar is over no link.
      await page.evaluate(() => {
        window.scrollTo(0, 0);
      });
    },
  },
  {
    ...storyState("a cover from a link", "threeFiles", "about"),
    open: async (page) => {
      await page.getByRole("button", { name: "From a link" }).click();
      await dialogIsOpen(page);
    },
  },
  {
    ...storyState("a file’s menu", "threeFiles", "about"),
    open: async (page) => {
      await page.getByRole("button", { name: "More for lantern-keeper-scan.pdf" }).click();
      await dialogIsOpen(page);
    },
  },
];

const settingsView = "**/api/v1/views/settings";

/** The settings have come from the server, so the account's own can be changed. */
async function displayIsDrawn(page: Page): Promise<void> {
  const density = page.getByRole("radiogroup", { name: "Row density" });
  await expect(density.getByRole("radio", { name: "Compact" })).toBeEnabled();
}

async function coversAreDrawn(page: Page): Promise<void> {
  await expect(page.getByRole("switch", { name: "Show all covers" })).toBeEnabled();
  await expect(page.getByRole("group", { name: "The shelf" })).toBeVisible();
}

async function logIsDrawn(page: Page): Promise<void> {
  await expect(page.locator(".se-days h2").first()).toBeVisible();
}

/** The Google Sheet as a made-up answer (phase 71): the test server has none linked. */
const sheetIs = (view: (typeof settingsMade.sheets)[keyof typeof settingsMade.sheets]) => {
  return (page: Page) => page.route("**/api/v1/sheet", (route) => route.fulfill({ json: view }));
};
const sheetSays = (words: string) => async (page: Page) => {
  await expect(page.getByText(words, { exact: true }).first()).toBeVisible();
};
/** The backups as a made-up answer (phase 73): the test server can make none. */
const backupsAre = (view: (typeof settingsMade.backups)[keyof typeof settingsMade.backups]) => {
  return (page: Page) => page.route("**/api/v1/backups", (route) => route.fulfill({ json: view }));
};
/** What Pull would find in a sheet (phase 72). */
const pullFinds = (view: (typeof settingsMade.pulls)[keyof typeof settingsMade.pulls]) => {
  return (page: Page) =>
    page.route("**/api/v1/previews/sheet-pull", (route) => route.fulfill({ json: view }));
};
const openLink = async (page: Page) => {
  await page.getByRole("button", { name: "Link your sheet" }).click();
  await dialogIsOpen(page);
};

const settings: readonly PageState[] = [
  { name: "Settings", path: "/settings", drawn: roomsAreDrawn },
  {
    name: "Settings, installed app",
    path: "/settings",
    drawn: roomsAreDrawn,
    installed: true,
    only: "phone",
  },
  { name: "Settings, Display", path: "/settings/display", drawn: displayIsDrawn },
  {
    name: "Settings, an explanation",
    path: "/settings/display",
    drawn: displayIsDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: "What Text size does" }).click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "Settings, large text in the sample",
    path: "/settings/display",
    drawn: displayIsDrawn,
    open: async (page) => {
      const size = page.getByRole("radiogroup", { name: "Text size" });
      await size.getByText("130%", { exact: true }).click();
      await expect(size.getByRole("radio", { name: "130%" })).toBeChecked();
      await expect(page.getByText("Saved")).toBeVisible();
    },
  },
  {
    name: "Settings, changed on another device",
    path: "/settings/display",
    before: (page) =>
      page.route("**/api/v1/settings", (route) =>
        route.fulfill({
          status: 409,
          contentType: "application/problem+json",
          json: {
            title: "x",
            status: 409,
            currentVersion: 90,
            // Neither of the two: what another version of the app might hold.
            current: { ...settingsMade.settings, version: 90, listDensity: "other" },
          },
        }),
      ),
    expects: /status of 409/,
    drawn: displayIsDrawn,
    open: async (page) => {
      await page.getByText("Compact", { exact: true }).click();
      await expect(page.getByText(/^This was changed on another device/)).toBeVisible();
    },
  },
  {
    name: "Settings, not loaded",
    path: "/settings/display",
    // Not a 500: that is what the guard fails a test for.
    before: (page) => page.route(settingsView, (route) => route.fulfill({ status: 404 })),
    expects: /status of 404/,
    drawn: async (page) => {
      await expect(page.getByText("Couldn’t load your settings")).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "Settings, offline",
    path: "/settings/display",
    drawn: displayIsDrawn,
    offline: true,
    open: async (page) => {
      await goOffline(page);
      await expect(page.getByText(/^You’re offline\. You can still change/)).toBeVisible();
    },
  },
  {
    name: "Settings, Reading",
    path: "/settings/reading",
    drawn: async (page) => {
      await expect(page.getByRole("button", { name: "One more" })).toBeEnabled();
    },
  },
  {
    name: "Settings, Rubric with a wrong date",
    path: "/settings/rubric",
    drawn: async (page) => {
      await expect(page.getByLabel(/ is Current since$/)).toBeEnabled();
    },
    open: async (page) => {
      await page.getByLabel(/ is Current since$/).fill("");
      await page.getByRole("link", { name: "Open Rubric" }).focus();
      await expect(page.getByText("Type a date, for example 28 Nov 2026.")).toBeVisible();
    },
  },
  { name: "Settings, Covers and spines", path: "/settings/covers", drawn: coversAreDrawn },
  {
    name: "Settings, Show all covers?",
    path: "/settings/covers",
    drawn: coversAreDrawn,
    open: async (page) => {
      await page.locator(".se-switch").click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "Settings, every volume",
    path: "/settings/covers",
    before: (page) =>
      page.route("**/api/v1/views/spines", (route) => route.fulfill({ json: settingsMade.spines })),
    drawn: coversAreDrawn,
    open: async (page) => {
      await page.getByRole("button", { name: /^Show all \d+ volumes$/ }).click();
      await page.getByRole("button", { name: /, picture stored$/ }).click();
      await expect(page.getByText("Picture stored", { exact: true })).toBeVisible();
    },
  },
  {
    name: "Settings, How the app is doing",
    path: "/settings/app",
    drawn: async (page) => {
      await expect(page.getByRole("link", { name: /^Open the log/ })).toBeVisible();
    },
  },
  {
    name: "Settings, Google Sheet, none linked",
    path: "/settings/sheet",
    drawn: sheetSays("No sheet linked yet"),
  },
  {
    name: "Settings, Google Sheet, the link refused",
    path: "/settings/sheet",
    before: (page) =>
      page.route("**/api/v1/sheet/link", (route) =>
        route.fulfill({
          status: 422,
          contentType: "application/problem+json",
          json: {
            title: "x",
            status: 422,
            errors: [
              {
                field: "link",
                code: "refused",
                message: "The app can’t open this sheet. Share it with the app first, as Editor.",
              },
            ],
          },
        }),
      ),
    expects: /status of 422/,
    drawn: sheetSays("No sheet linked yet"),
    open: async (page) => {
      await openLink(page);
      await page.getByLabel("Link to the sheet").fill("made up");
      await page.getByRole("button", { name: "Link sheet" }).click();
      await expect(page.getByText(/^The app can’t open this sheet\./)).toBeVisible();
    },
  },
  {
    name: "Settings, Google Sheet, up to date",
    path: "/settings/sheet",
    before: sheetIs(settingsMade.sheets.good),
    drawn: sheetSays("Your sheet is up to date"),
  },
  {
    name: "Settings, Google Sheet, pushing",
    path: "/settings/sheet",
    before: sheetIs(settingsMade.sheets.pushing),
    drawn: sheetSays("Writing to your sheet…"),
  },
  {
    name: "Settings, Google Sheet, behind",
    path: "/settings/sheet",
    before: sheetIs(settingsMade.sheets.behind),
    drawn: sheetSays("Your sheet is behind"),
  },
  {
    name: "Settings, Google Sheet, lost",
    path: "/settings/sheet",
    before: sheetIs(settingsMade.sheets.lost),
    drawn: sheetSays("The app can’t open your sheet any more"),
    open: async (page) => {
      await page.getByRole("button", { name: "Change the link" }).click();
      await dialogIsOpen(page);
    },
  },
  {
    name: "Settings, the line on top, all right",
    path: "/settings",
    before: sheetIs(settingsMade.sheets.good),
    drawn: sheetSays("Everything is all right"),
  },
  {
    name: "Settings, the line on top, red",
    path: "/settings",
    before: sheetIs(settingsMade.sheets.behind),
    drawn: sheetSays("Your sheet is behind"),
  },
  {
    name: "Settings, a push that failed today",
    path: "/settings/app",
    before: sheetIs(settingsMade.sheets.behind),
    drawn: sheetSays("Yesterday at 21:38"),
  },
  {
    name: "Settings, the line on top, an old backup",
    path: "/settings",
    before: (page) =>
      page.route("**/api/v1/sheet", (route) =>
        route.fulfill({ json: { ...settingsMade.sheets.good, line: settingsMade.oldBackupLine } }),
      ),
    drawn: sheetSays("Last backup 4 days ago"),
  },
  {
    name: "Settings, Backups, not set up",
    path: "/settings/backups",
    drawn: sheetSays("Backups aren’t set up yet"),
  },
  {
    name: "Settings, Backups, none yet",
    path: "/settings/backups",
    before: backupsAre(settingsMade.backups.empty),
    drawn: sheetSays("No backup yet"),
  },
  {
    name: "Settings, Backups, all of them",
    path: "/settings/backups",
    before: backupsAre(settingsMade.backups.good),
    drawn: sheetSays("Your data is backed up"),
    open: async (page) => {
      await page.getByRole("button", { name: "Show all 6" }).click();
      await expect(page.getByRole("button", { name: "Show fewer" })).toBeVisible();
      // Scanned from the top, where the floating Log button is over none of the rows' dots.
      await page.evaluate(() => {
        window.scrollTo(0, 0);
      });
    },
  },
  {
    name: "Settings, Backups, Excel or JSON",
    path: "/settings/backups",
    before: backupsAre(settingsMade.backups.good),
    drawn: sheetSays("Your data is backed up"),
    open: async (page) => {
      await page.getByRole("button", { name: "Download everything" }).click();
      await expect(page.getByRole("menuitem", { name: "Excel" })).toBeVisible();
    },
  },
  {
    name: "Settings, Backups, after a check",
    path: "/settings/backups",
    before: backupsAre(settingsMade.backups.checked),
    drawn: sheetSays("All right, checked today"),
  },
  {
    name: "Settings, Backups, the menu of one",
    path: "/settings/backups",
    before: backupsAre(settingsMade.backups.checked),
    drawn: sheetSays("Your data is backed up"),
    open: async (page) => {
      await page.getByRole("button", { name: "Backup of 29 Dec 2026, 01:06" }).click();
      await expect(page.getByRole("menuitem", { name: "Check this backup" })).toBeVisible();
    },
  },
  {
    name: "Settings, Backups, an old one",
    path: "/settings/backups",
    before: backupsAre(settingsMade.backups.old),
    drawn: sheetSays("Last backup 4 days ago"),
  },
  {
    name: "Settings, Backups, running",
    path: "/settings/backups",
    before: backupsAre(settingsMade.backups.running),
    drawn: sheetSays("Backing up…"),
  },
  {
    name: "Settings, Backups, failed",
    path: "/settings/backups",
    before: backupsAre(settingsMade.backups.failed),
    drawn: sheetSays("The backup didn’t work"),
  },
  { name: "Settings, About and credits", path: "/settings/about" },
  {
    name: "Pull, everything ticked",
    path: "/settings/pull",
    before: pullFinds(settingsMade.pulls.offers),
    drawn: sheetSays("The Night Ferry"),
  },
  {
    name: "Pull, two left out",
    path: "/settings/pull",
    before: pullFinds(settingsMade.pulls.offers),
    drawn: sheetSays("The Night Ferry"),
    open: async (page) => {
      await page.getByRole("checkbox", { name: "The Quiet Festival" }).press("Space");
      await page.getByRole("checkbox", { name: /^An Alternate Ending/ }).press("Space");
      await expect(page.getByRole("button", { name: "Accept 4 changes" })).toBeVisible();
    },
  },
  {
    name: "Pull, nothing new",
    path: "/settings/pull",
    before: pullFinds(settingsMade.pulls.unchanged),
    drawn: sheetSays("Nothing new in your sheet"),
  },
  {
    name: "Pull, the sheet not read",
    path: "/settings/pull",
    before: pullFinds(settingsMade.pulls.failed),
    drawn: sheetSays("Your sheet couldn’t be read"),
  },
  {
    name: "Pull, no sheet linked",
    path: "/settings/pull",
    drawn: sheetSays("No sheet linked yet"),
  },
  { name: "The log", path: "/settings/log", drawn: logIsDrawn },
  {
    name: "The log, a problem open",
    path: "/settings/log?open=E-7K2M4P",
    before: (page) =>
      page.route("**/api/v1/app-log*", (route) => route.fulfill({ json: settingsMade.log })),
    drawn: async (page) => {
      await expect(page.locator(".se-problem dl")).toBeVisible();
    },
  },
  {
    name: "The log, nothing found",
    path: "/settings/log?q=E-ZZZZZZ&show=problems",
    drawn: async (page) => {
      await expect(page.getByRole("heading", { name: "Nothing found" })).toBeVisible();
    },
  },
  {
    name: "The installed app’s way to Settings",
    path: "/camps",
    installed: true,
    only: "phone",
    open: async (page) => {
      await (await openSection(page, "Explore")).getByRole("link", { name: "Settings" }).focus();
    },
  },
];

async function roomsAreDrawn(page: Page): Promise<void> {
  const rooms = page.getByRole("navigation", { name: "Settings" });
  await expect(rooms.getByRole("link", { name: "Display" })).toBeVisible();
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
  ...settings,
  { name: "What’s new", path: "/whats-new" },
  ...sideContent,
  ...rankings,
  ...volumes,
  ...journey,
  ...stats,
  ...chapters,
  ...queue,
  ...story,
  ...storyForm,
  ...characters,
  ...locations,
  ...camps,
  ...guide,
  ...infoIcons,
  ...rubric,
  ...rubricVersion,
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
  {
    name: "The menu of Reading",
    path: "/stats",
    drawn: statsAreDrawn,
    open: async (page) => {
      await openSection(page, "Reading");
    },
  },
  {
    name: "The menu of Explore",
    path: "/stats",
    drawn: statsAreDrawn,
    open: async (page) => {
      await openSection(page, "Explore");
    },
  },
  {
    name: "The menu of Reading, installed app",
    path: "/stats",
    drawn: statsAreDrawn,
    installed: true,
    only: "phone",
    open: async (page) => {
      await openSection(page, "Reading");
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
