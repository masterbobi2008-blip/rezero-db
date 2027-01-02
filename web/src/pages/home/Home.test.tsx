import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import {
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeView } from "../../api/client";
import { followReadingPosition } from "../../api/cache";
import { dropAllViews, resetKeptForTests } from "../../api/kept";
import { resetConnectionForTests } from "../../outbox/connection";
import { forgetReports } from "../../crash/report";
import { routeTree } from "../../routeTree.gen";
import { openStore } from "../../sw/store";
import { homeView, sampleStory } from "./fixture";

// Home on a made-up API (phase 29, Bobi's picks in docs/design/concept-3-picks.md): the hero,
// Now reading and its bar, the week, the shelf, Up next, every state, and that it follows the
// views being asked again after a save, a delete or a restore. The page shows what the server
// sends and works nothing out.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(async () => {
  cleanup();
  forgetReports();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
  resetKeptForTests();
  resetConnectionForTests();
  await (await openStore()).clear();
});

/** A browser whose media queries say what the test says (the rest are false). */
function media(matching: string[]) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

type Reply = { status: number; body?: unknown } | "offline" | "never";
type Answer = () => Reply;

interface Served {
  paths: string[];
}

/** The API, made up: the session, the version and Home's view (a function, so a test can change it). */
function serve(home: Answer, versionOffline = false): Served {
  const served: Served = { paths: [] };
  vi.stubGlobal("fetch", async (request: Request) => {
    const { pathname } = new URL(request.url);
    served.paths.push(`${request.method} ${pathname}`);
    let reply: Reply = { status: 404 };
    if (pathname === "/api/v1/session")
      reply = { status: 200, body: { name: "someone", devices: [] } };
    else if (pathname === "/api/v1/health")
      reply = versionOffline ? "offline" : { status: 200, body: { version: "0.29" } };
    else if (pathname === "/api/v1/views/home") reply = home();
    if (reply === "offline") throw new TypeError("Failed to fetch");
    if (reply === "never") return new Promise<Response>(() => undefined);
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: {
        "Content-Type": reply.status >= 400 ? "application/problem+json" : "application/json",
      },
    });
  });
  return served;
}

const ok =
  (view: HomeView): Answer =>
  () => ({ status: 200, body: view });

function open(path = "/") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

async function home(view: HomeView = homeView(), path = "/") {
  media([]);
  serve(ok(view));
  const opened = open(path);
  await screen.findByRole("heading", { level: 1, name: /days? into your journey/ });
  return opened;
}

describe("the hero", () => {
  it("shows the greeting, the day number as a link to the Journey page, and the date", async () => {
    await home();
    expect(screen.getByText("Good afternoon, Bobi")).toBeTruthy();
    const day = screen.getByRole("link", { name: "171 days into your journey" });
    expect(day.getAttribute("href")).toBe("/journey");
    expect(day.textContent).toContain("171");
    expect(screen.getByText("Friday, 18 Dec 2026")).toBeTruthy();
  });

  it("says the API's greeting: morning, evening and late", async () => {
    for (const [greeting, words] of [
      ["morning", "Good morning, Bobi"],
      ["evening", "Good evening, Bobi"],
      ["late", "Up late, Bobi?"],
    ] as const) {
      await home(homeView({ greeting }));
      expect(screen.getByText(words)).toBeTruthy();
      cleanup();
    }
  });

  it("is day 1 in the singular", async () => {
    await home(homeView({ journeyDay: 1, today: "2026-07-01" }));
    expect(screen.getByRole("link", { name: "1 day into your journey" })).toBeTruthy();
    expect(screen.getByText("day into")).toBeTruthy();
  });

  it("has no scene picker and no sample switch, and the scene is summer evening by default", async () => {
    await home();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText(/Sample data/)).toBeNull();
    expect(document.documentElement.getAttribute("data-scene")).toBe("summer-evening");
  });

  it("keeps `?scene=` for the deck's colours and Log reading's link", async () => {
    await home(homeView(), "/?scene=winter-night");
    expect(document.documentElement.getAttribute("data-scene")).toBe("winter-night");
    const pill = screen.getByRole("link", { name: "Log reading" });
    expect(pill.getAttribute("href")).toBe(
      "/log?from=%2F%3Fscene%3Dwinter-night&scene=winter-night",
    );
  });
});

describe("Now reading", () => {
  it("shows the cover, the title, what it is, the bar, the numbers and the chapter line", async () => {
    await home();
    const now = screen.getByRole("region", { name: "Now reading" });
    const inside = within(now);
    expect(
      inside.getByRole("heading", { level: 3, name: "A Quiet Errand (made up)" }),
    ).toBeTruthy();
    expect(inside.getByText("Side story, after Volume 6")).toBeTruthy();
    expect(inside.getByText("40 of 180 pages")).toBeTruthy();
    expect(inside.getByText("Chapter 3 of 6 · 12 pages to its end")).toBeTruthy();
    const bar = inside.getByRole("progressbar", { name: "Pages read" });
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
    expect(bar.getAttribute("aria-valuemax")).toBe("180");
    // The bar is scaled by CSS from the two numbers: React only passes them on.
    expect(bar.style.getPropertyValue("--done")).toBe("40");
    expect(bar.style.getPropertyValue("--total")).toBe("180");
    expect(inside.getByRole("link", { name: "Log reading" }).getAttribute("href")).toBe(
      "/log?from=%2F",
    );
  });

  it("is an empty bar when the last page is unknown, and says so in the API's words", async () => {
    const item = {
      ...sampleStory,
      progress: { ...sampleStory.progress, textPages: 0, pagesLeft: 0 },
      pagesLine: "40 pages read",
      chapterLine: undefined,
    };
    await home(homeView({ current: item }));
    const now = within(screen.getByRole("region", { name: "Now reading" }));
    expect(now.getByText("40 pages read")).toBeTruthy();
    expect(now.queryByRole("progressbar")).toBeNull();
  });

  it("says nothing has started when nothing is being read, and still offers Log reading", async () => {
    await home(homeView({ current: undefined }));
    const now = within(screen.getByRole("region", { name: "Now reading" }));
    expect(now.getByText("Nothing started yet. The first page is waiting.")).toBeTruthy();
    expect(now.getByRole("link", { name: "Log reading" })).toBeTruthy();
  });

  it("shows the API's placeholder words when the cover rule hides the cover", async () => {
    await home(
      homeView({ current: { ...sampleStory, cover: { shown: false, placeholder: "Vol. 9" } } }),
    );
    expect(
      within(screen.getByRole("region", { name: "Now reading" })).getByText("Vol. 9"),
    ).toBeTruthy();
  });
});

describe("This week", () => {
  it("reads each day out as the API's words, with the count and the short name under the spirit", async () => {
    await home();
    const week = within(screen.getByRole("region", { name: "This week" }));
    expect(week.getByText("6 pages today")).toBeTruthy();
    const items = week.getAllByRole("listitem");
    expect(items).toHaveLength(7);
    const words = items.map((li) => li.querySelector(".sr-only")?.textContent);
    expect(words).toEqual([
      "Monday: 18 pages",
      "Tuesday: no pages",
      "Wednesday: 25 pages",
      "Thursday: no pages",
      "Friday, today: 6 pages",
      "Saturday: not yet",
      "Sunday: not yet",
    ]);
    expect(items[0]?.textContent).toContain("Mon");
    expect(items[1]?.textContent).toContain("–");
    expect(items[4]?.getAttribute("aria-current")).toBe("date");
    expect(items[5]?.getAttribute("aria-current")).toBeNull();
  });
});

describe("The shelf and Up next", () => {
  it("stands the last five finished volumes on the plank, each opening its page", async () => {
    await home();
    const shelf = within(screen.getByRole("region", { name: "Your shelf" }));
    const links = shelf.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("aria-label"))).toEqual([
      "Volume 2, finished in 9 days",
      "Volume 3, finished in 9 days",
      "Volume 4, finished in 9 days",
      "Volume 5, finished in 9 days",
      "Volume 6, finished in 9 days",
    ]);
    expect(links[0]?.getAttribute("href")).toBe("/volumes/2");
    expect(shelf.getByText("6 volumes finished · 9 side stories completed")).toBeTruthy();
    expect(shelf.queryByText("Reading now")).toBeNull();
    expect(document.querySelector(".hm-spine-real")).toBeNull();
  });

  it("shows a real spine, and the invented one when it can't be loaded", async () => {
    const base = homeView();
    const image = "/api/v1/media/files/made-up/thumb";
    const recent = base.shelf.recent.map((v) => (v.number === 4 ? { ...v, image } : v));
    await home(homeView({ shelf: { ...base.shelf, recent } }));
    const link = screen.getByRole("link", { name: "Volume 4, finished in 9 days" });
    const picture = link.querySelector("img");
    expect(picture?.getAttribute("src")).toBe(image);
    expect(document.querySelectorAll(".hm-spine")).toHaveLength(4);
    if (picture !== null) fireEvent.error(picture);
    expect(link.querySelector("img")).toBeNull();
    expect(document.querySelectorAll(".hm-spine")).toHaveLength(5);
  });

  it("outlines and labels the volume being read, and shows nothing for volumes not reached", async () => {
    const base = homeView();
    const view = homeView({
      shelf: { ...base.shelf, reading: { number: 7, label: "Volume 7, reading now" } },
    });
    await home(view);
    const shelf = within(screen.getByRole("region", { name: "Your shelf" }));
    expect(shelf.getByRole("img", { name: "Volume 7, reading now" })).toBeTruthy();
    expect(shelf.getByText("Reading now")).toBeTruthy();
    expect(shelf.queryByText(/Volume 8/)).toBeNull();
  });

  it("stands a side story being read there too, with the server's words on its drawn spine", async () => {
    const base = homeView();
    const reading = { number: 0, text: "EX 1", label: "The Made-up Harbour, reading now" };
    await home(homeView({ shelf: { ...base.shelf, reading } }));
    const spine = screen.getByRole("img", { name: "The Made-up Harbour, reading now" });
    expect(spine.querySelector(".hm-spine--now")?.textContent).toBe("EX 1");
    expect(spine.querySelector("img")).toBeNull();
    cleanup();
    // An EX volume with a picture stands there with its real spine.
    const image = "/api/v1/media/files/made-up/thumb";
    await home(homeView({ shelf: { ...base.shelf, reading: { ...reading, image } } }));
    const real = screen.getByRole("img", { name: "The Made-up Harbour, reading now" });
    expect(real.querySelector("img.hm-spine-real.hm-spine--now")?.getAttribute("src")).toBe(image);
    cleanup();
    // Any other story has only its mark: no number that isn't there.
    await home(homeView({ shelf: { ...base.shelf, reading: { number: 0, label: "Made up" } } }));
    expect(document.querySelector(".hm-spine--now")?.textContent).toBe("");
  });

  it("has a word for an empty shelf", async () => {
    const base = homeView();
    await home(
      homeView({
        shelf: {
          ...base.shelf,
          volumes: [],
          recent: [],
          completedStories: 0,
          line: "0 volumes finished · 0 side stories completed",
        },
      }),
    );
    expect(screen.getByText("Your first finished volume will stand here.")).toBeTruthy();
  });

  it("shows Up next with its cover, title and length, and no queue finish date", async () => {
    await home();
    const next = within(screen.getByRole("region", { name: "Up next" }));
    expect(next.getByText("Volume 7")).toBeTruthy();
    expect(next.getByText("Main volume · 260 pages")).toBeTruthy();
    expect(next.getByText("Vol. 7")).toBeTruthy(); // the cover rule hides it: the API's placeholder
    expect(screen.queryByText(/Queue finishes/)).toBeNull();
    expect(screen.queryByText(/20 Jan 2027/)).toBeNull();
  });

  it("says nothing is queued when nothing is", async () => {
    await home(homeView({ upNext: undefined }));
    expect(
      within(screen.getByRole("region", { name: "Up next" })).getByText("Nothing queued."),
    ).toBeTruthy();
  });
});

describe("the page's order and links", () => {
  it("has the Now reading, This week, Your shelf and Up next sections in the picks' order", async () => {
    await home();
    const names = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(names).toEqual(["Now reading", "This week", "Your shelf", "Up next"]);
  });

  it("has no row of section links: the shell's bars are the section links", async () => {
    await home();
    expect(screen.queryByRole("link", { name: /^Explore ·/ })).toBeNull();
    expect(screen.queryByText("Design concept 3")).toBeNull();
    expect(screen.getByRole("link", { name: "What’s new" })).toBeTruthy();
    expect(await screen.findByText(/Version 0\.29/)).toBeTruthy();
  });

  it("opens Journey from the day number, and a volume's page from a spine", async () => {
    const { router } = await home();
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "171 days into your journey" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/journey");
    });
    expect(await screen.findByRole("heading", { name: "Journey", level: 1 })).toBeTruthy();
    await router.navigate({ to: "/" });
    await screen.findByRole("heading", { level: 1, name: /into your journey/ });
    await user.click(screen.getByRole("link", { name: "Volume 6, finished in 9 days" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/volumes/6");
    });
  });

  it("sends the old design-concept address to Home, keeping the scene", async () => {
    const { router } = await home(homeView(), "/concept/3/journey?scene=autumn-day");
    expect(router.state.location.pathname).toBe("/");
    expect(document.documentElement.getAttribute("data-scene")).toBe("autumn-day");
  });
});

describe("the states", () => {
  it("shows the scene's frame and blocks while loading, and tells a screen reader once", async () => {
    media([]);
    serve(() => "never");
    open();
    expect(await screen.findByText("Loading Home…")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Now reading" })).toBeNull();
  });

  it("shows the API's own error ID and a way to try again when Home fails", async () => {
    media([]);
    let fail = true;
    const served = serve(() =>
      fail
        ? {
            status: 500,
            body: {
              type: "urn:x",
              title: "Something went wrong.",
              status: 500,
              errorId: "E-ABCDEF",
            },
          }
        : { status: 200, body: homeView() },
    );
    open();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("Couldn’t load Home")).toBeTruthy();
    expect(screen.getByText("Error ID: E-ABCDEF")).toBeTruthy();
    // Nothing is reported: the ID is already in the log.
    expect(served.paths.filter((p) => p.includes("crash"))).toEqual([]);
    fail = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: /days into your journey/ }),
    ).toBeTruthy();
  });

  it("opens from the copy kept on the device when the server can't be reached, 'as of …'", async () => {
    media([]);
    let offline = false;
    serve(() => (offline ? "offline" : { status: 200, body: homeView() }));
    const { queryClient } = open();
    await screen.findByRole("heading", { level: 1, name: /days into your journey/ });
    await waitFor(async () => {
      expect(await (await openStore()).getView("views|home")).toBeDefined();
    });
    // Another visit, offline: the kept copy shows.
    cleanup();
    queryClient.clear();
    offline = true;
    open();
    expect(
      await screen.findByRole("heading", { level: 1, name: /days into your journey/ }),
    ).toBeTruthy();
    expect(await screen.findByText(/^As of /)).toBeTruthy();
    expect(screen.getByText(/You’re offline/)).toBeTruthy();
    expect(screen.getByText("40 of 180 pages")).toBeTruthy();
  });

  it("says Home isn't on the device yet when offline with no copy", async () => {
    media([]);
    // Every request fails on the network (an answer of any kind, even the version's, would say
    // the server can be reached).
    serve(() => "offline", true);
    open();
    expect(await screen.findByText("Home isn’t on this device yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

describe("Home follows a save, a delete and a restore", () => {
  /** What every one of them does afterwards (outbox/queue.ts, daily-log/trash.ts): ask the views again. */
  it("shows the new numbers when the views are asked again", async () => {
    media([]);
    let view = homeView();
    serve(() => ({ status: 200, body: view }));
    const { queryClient } = open();
    await screen.findByRole("heading", { level: 1, name: /days into your journey/ });
    expect(screen.getByText("6 pages today")).toBeTruthy();
    expect(screen.getByText("40 of 180 pages")).toBeTruthy();

    // A save: 20 more pages today.
    const base = homeView();
    view = homeView({
      current: {
        ...sampleStory,
        progress: { ...sampleStory.progress, pagesDone: 60, pagesRead: 60 },
        pagesLine: "60 of 180 pages",
      },
      week: { ...base.week, pagesToday: 26, line: "26 pages today" },
    });
    await queryClient.invalidateQueries({ queryKey: ["views"] });
    expect(await screen.findByText("60 of 180 pages")).toBeTruthy();
    expect(screen.getByText("26 pages today")).toBeTruthy();
    expect(
      screen.getByRole("progressbar", { name: "Pages read" }).getAttribute("aria-valuenow"),
    ).toBe("60");

    // A delete, then a restore: the numbers go back and forward again.
    view = homeView();
    await queryClient.invalidateQueries({ queryKey: ["views"] });
    expect(await screen.findByText("40 of 180 pages")).toBeTruthy();
    expect(screen.getByText("6 pages today")).toBeTruthy();
  });

  it("asks again each time Home opens", async () => {
    media([]);
    const served = serve(ok(homeView()));
    const { router } = open();
    await screen.findByRole("heading", { level: 1, name: /days into your journey/ });
    await router.navigate({ to: "/settings" });
    await screen.findByRole("heading", { name: "Settings", level: 1 });
    await router.navigate({ to: "/" });
    await screen.findByRole("heading", { level: 1, name: /days into your journey/ });
    await waitFor(() => {
      expect(
        served.paths.filter((p) => p === "GET /api/v1/views/home").length,
      ).toBeGreaterThanOrEqual(2);
    });
  });

  it("drops the other views when its answer says the reading position moved (cache.ts)", async () => {
    media([]);
    let view = homeView();
    serve(() => ({ status: 200, body: view }));
    const { queryClient } = open();
    const stop = followReadingPosition(queryClient);
    await screen.findByRole("heading", { level: 1, name: /days into your journey/ });
    queryClient.setQueryData(["views", "daily-log"], { made: "up" });
    // A delete that lowers the position (it hides more, never shows more), then Home asks again.
    view = homeView({ readingPosition: 5 });
    await queryClient.invalidateQueries({ queryKey: ["views", "home"] });
    await waitFor(() => {
      expect(queryClient.getQueryData(["views", "daily-log"])).toBeUndefined();
    });
    stop();
  });
});
