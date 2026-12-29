import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StatsView } from "../../api/client";
import { dropAllViews } from "../../api/kept";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { fromAt, readStats, windowAt } from "./address";
import { forgetVisit } from "./device";
import { firstStats, longStats, sampleStats, unscoredStats } from "./fixture";

// Stats on a made-up stand-in for the server (phase 52), as Bobi's picks describe it: the top, the
// three charts with what a press opens, their addresses, the tables, More stats and the states.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const serve = (view: StatsView) =>
  fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/stats": { status: 200, body: view },
  });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  vi.stubGlobal("scrollBy", () => undefined);
  serve(sampleStats);
});
afterEach(async () => {
  cleanup();
  forgetVisit();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function open(address = "/stats") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient: client },
    history: createMemoryHistory({ initialEntries: [address] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return {
    user: userEvent.setup(),
    address: () => decodeURIComponent(router.state.location.href),
    back: () => {
      router.history.back();
    },
  };
}

const onPhone = () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: ["(max-width: 700px)", "(max-width: 1000px)"].includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

const heading = (name: string, level = 2) => screen.findByRole("heading", { level, name });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const weeks = () => within(screen.getByRole("group", { name: "Weeks" })).getAllByRole("button");
const link = (name: string | RegExp) => screen.getByRole("link", { name });
const goesTo = (name: string | RegExp) => decodeURIComponent(link(name).getAttribute("href") ?? "");

describe("the page", () => {
  it("says the total, the pace and the four figures", async () => {
    open();
    expect(await heading("614 pages read in 47 days", 1)).toBeTruthy();
    expect(document.title).toBe("Stats · Re:Zero DB");
    expect(screen.getByText("13.1 pages a day, 19.3 per reading day")).toBeTruthy();
    const figures = document.querySelector(".sa-figures");
    expect(figures?.textContent).toBe(
      "days so far47reading days, 15 rest days32pages614pages per reading day19.3",
    );
  });

  it("opens on the weeks, with nothing pressed and More stats closed", async () => {
    open();
    expect(await heading("Pages per week")).toBeTruthy();
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
    ]);
    expect(weeks().every((w) => w.getAttribute("aria-pressed") === "false")).toBe(true);
    expect(button("More stats").getAttribute("aria-expanded")).toBe("false");
  });

  it("changes the chart as a step, so Back returns, and the arrows change it too", async () => {
    const { user, address, back } = open();
    await user.click(await screen.findByRole("tab", { name: /^Total pages/ }));
    expect(await heading("Total pages at the end of each month")).toBeTruthy();
    expect(address()).toBe("/stats?chart=total");
    await user.keyboard("{ArrowRight}");
    expect(await heading("Scores of the side stories")).toBeTruthy();
    expect(address()).toBe("/stats?chart=scores");
    expect(document.activeElement?.id).toBe("sa-tab-scores");
    back();
    expect(await heading("Total pages at the end of each month")).toBeTruthy();
    back();
    expect(await heading("Pages per week")).toBeTruthy();
  });

  it("counts everything, volumes or side stories, on the weeks and the total alike", async () => {
    const { user, address } = open();
    await user.click(await screen.findByRole("button", { name: "Side stories" }));
    expect(await heading("Pages of side stories per week")).toBeTruthy();
    expect(address()).toBe("/stats?show=side-stories");
    expect(button("6 Jul – 12 Jul 2026: 16 pages")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /^Scores/ }));
    expect(await heading("Scores of the side stories")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "What is counted" })).toBeNull();
    // What was chosen comes back after the scores, and side stories have no books.
    await user.click(screen.getByRole("tab", { name: /^Total pages/ }));
    expect(await heading("Total pages of side stories at the end of each month")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Finished volumes" })).toBeNull();
    expect(screen.getByText("Press a month to read it here.")).toBeTruthy();
  });
});

describe("the weeks", () => {
  it("opens a week into its days and closes it at the second press", async () => {
    const { user, address } = open();
    await user.click(await screen.findByRole("button", { name: "27 Jul – 2 Aug 2026: 145 pages" }));
    expect(await heading("27 Jul – 2 Aug 2026", 3)).toBeTruthy();
    expect(address()).toBe("/stats?week=2026-07-27");
    expect(screen.getByRole("img", { name: "Mon 145 pages, Tue rest day" })).toBeTruthy();
    expect(screen.getByText("Volume 1")).toBeTruthy();
    expect(goesTo("Open in the Daily Log")).toBe("/daily-log?day=2026-07-27");
    await user.click(button("27 Jul – 2 Aug 2026: 145 pages"));
    await waitFor(() => {
      expect(address()).toBe("/stats");
    });
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
  });

  it("counts only what the switch says in an opened week", async () => {
    open("/stats?week=2026-07-27&show=side-stories");
    expect(await heading("27 Jul – 2 Aug 2026", 3)).toBeTruthy();
    expect(screen.getByText("30 pages, 1 reading day")).toBeTruthy();
    expect(screen.queryByText("Volume 1")).toBeNull();
  });

  it("goes to the week before and after, not past the last one, and Escape gives the bar back", async () => {
    const { user } = open("/stats?week=2026-08-03");
    await user.click(await screen.findByRole("button", { name: "The week after" }));
    expect(await heading("10 Aug – 13 Aug 2026", 3)).toBeTruthy();
    expect(screen.getByText("78 pages so far, 1 reading day")).toBeTruthy();
    expect(button("The week after").getAttribute("aria-disabled")).toBe("true");
    await user.click(button("The week after"));
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("10 Aug – 13 Aug 2026");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    });
    expect(document.activeElement?.getAttribute("data-week")).toBe("2026-08-10");
  });

  it("is one stop for the keyboard; with a week open the arrows open the next one", async () => {
    const { user } = open();
    await heading("Pages per week");
    expect(weeks().filter((w) => w.tabIndex === 0)).toHaveLength(1);
    weeks().at(-1)?.focus();
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement?.getAttribute("data-week")).toBe("2026-08-03");
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    await user.keyboard("{Enter}");
    expect(await heading("3 Aug – 9 Aug 2026", 3)).toBeTruthy();
    await user.keyboard("{Home}");
    expect(await heading("1 Jul – 5 Jul 2026", 3)).toBeTruthy();
    expect(document.activeElement?.getAttribute("data-week")).toBe("2026-06-29");
  });

  it("writes the number over the best week alone, the earliest of a tie, for what is counted", async () => {
    const { user } = open();
    await heading("Pages per week");
    const best = () => [...document.querySelectorAll(".sa-best")].map((b) => b.textContent);
    expect(best()).toEqual(["145"]);
    await user.click(button("Volumes"));
    await waitFor(() => {
      expect(best()).toEqual(["115"]);
    });
  });
});

describe("a long journey", () => {
  beforeEach(() => serve(longStats));

  it("shows the newest 26 weeks, and the frame moves to older ones", async () => {
    const { user, address } = open();
    expect(await heading("Pages per week, last 26 weeks")).toBeTruthy();
    expect(weeks()).toHaveLength(26);
    expect(screen.getByText("All 40 weeks")).toBeTruthy();
    const frame = screen.getByRole("slider", { name: "Weeks shown" });
    expect(frame.getAttribute("aria-valuetext")).toBe("5 Oct 2026 – 1 Apr 2027");
    frame.focus();
    await user.keyboard("{ArrowLeft}");
    expect(await heading("Pages per week, 7 Sep 2026 – 7 Mar 2027")).toBeTruthy();
    expect(address()).toBe("/stats?from=2026-09-07");
    await user.keyboard("{Home}");
    expect(await heading("Pages per week, 1 Jul 2026 – 27 Dec 2026")).toBeTruthy();
    await user.keyboard("{End}");
    expect(await heading("Pages per week, last 26 weeks")).toBeTruthy();
    expect(address()).toBe("/stats");
  });

  it("closes a week that leaves the window, and moves the window to one opened outside it", async () => {
    const { user, address } = open("/stats?week=2027-03-29");
    expect(await heading("29 Mar – 1 Apr 2027", 3)).toBeTruthy();
    screen.getByRole("slider").focus();
    await user.keyboard("{ArrowLeft}");
    await waitFor(() => {
      expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    });
    expect(address()).toBe("/stats?from=2026-09-07");
    weeks()[0]?.focus();
    await user.keyboard("{Enter}");
    expect(await heading("7 Sep – 13 Sep 2026", 3)).toBeTruthy();
    await user.keyboard("{ArrowLeft}");
    expect(await heading("31 Aug – 6 Sep 2026", 3)).toBeTruthy();
    expect(address()).toBe("/stats?from=2026-08-31&week=2026-08-31");
    expect(document.activeElement?.getAttribute("data-week")).toBe("2026-08-31");
  });

  it("stands many books thinner, and numbers only every fifth", async () => {
    open("/stats?chart=total");
    await heading("Total pages at the end of each month");
    expect(document.querySelector(".sa-thin")).not.toBeNull();
    expect([...document.querySelectorAll(".sa-book-number")].map((n) => n.textContent)).toEqual([
      "5",
      "10",
      "15",
      "20",
    ]);
  });

  it("works out the window from the address and the open week", () => {
    const list = longStats.weeks.weeks;
    expect(windowAt(list, undefined, -1)).toBe(14);
    expect(windowAt(list, "2026-07-06", -1)).toBe(1);
    expect(windowAt(list, "2020-01-06", -1)).toBe(14);
    expect(windowAt(list, undefined, 3)).toBe(3);
    expect(windowAt(list, "2026-06-29", 30)).toBe(5);
    expect(fromAt(list, 14)).toBeUndefined();
    expect(fromAt(list, 1)).toBe("2026-07-06");
    expect(windowAt(sampleStats.weeks.weeks, "2026-07-06", 2)).toBe(0);
  });
});

describe("the total", () => {
  it("says a pressed book or month in the line under it, one at a time", async () => {
    const { user, address } = open("/stats?chart=total");
    await user.click(
      await screen.findByRole("button", { name: "Volume 2, finished 7 Aug 2026, at 412 pages" }),
    );
    expect(await screen.findByText("finished 7 Aug 2026, at 412 pages")).toBeTruthy();
    expect(goesTo("Open Volume 2")).toBe("/volumes/2");
    expect(address()).toBe("/stats?chart=total&volume=2");
    await user.click(button("July: 360 pages, 360 in all"));
    expect(await screen.findByText("360 pages, 360 in all")).toBeTruthy();
    expect(screen.queryByText("finished 7 Aug 2026, at 412 pages")).toBeNull();
    expect(address()).toBe("/stats?chart=total&month=2026-07");
    await user.keyboard("{Escape}");
    expect(await screen.findByText("Press a month or a book to read it here.")).toBeTruthy();
    expect(document.activeElement?.getAttribute("data-month")).toBe("2026-07");
  });

  it("keeps the months and the books one stop each", async () => {
    const { user } = open("/stats?chart=total");
    await heading("Total pages at the end of each month");
    for (const name of ["Months", "Finished volumes"]) {
      const all = within(screen.getByRole("group", { name })).getAllByRole("button");
      expect(all.filter((b) => b.tabIndex === 0)).toHaveLength(1);
      all.at(-1)?.focus();
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(all[0]);
      expect(all[0]?.tabIndex).toBe(0);
    }
  });
});

describe("the scores", () => {
  it("lists the best on top; a group opens its stories, an empty one can't be pressed", async () => {
    const { user, address } = open("/stats?chart=scores");
    expect(await screen.findByText("26 scored")).toBeTruthy();
    expect(
      [...document.querySelectorAll(".sa-score")].map(
        (r) =>
          `${r.querySelector(".sa-range")?.textContent ?? ""}${r.querySelector("b")?.textContent ?? ""}`,
      ),
    ).toEqual(["9–104", "8–8.993", "6–7.999", "5–5.994", "4–4.990", "2–3.993", "0–1.993"]);
    expect(button("4 to 4.99: 0 stories").hasAttribute("disabled")).toBe(true);
    await user.click(button("6 to 7.99: 9 stories"));
    expect(await heading("6 to 7.99", 3)).toBeTruthy();
    expect(address()).toBe("/stats?chart=scores&group=6-7.99");
    const panel = document.querySelector<HTMLElement>(".sa-stories");
    expect(within(panel ?? document.body).getAllByRole("link")).toHaveLength(8);
    expect(goesTo("All 9 in Rankings")).toBe("/rankings?group=6-7.99");
    await user.click(button("Close"));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    });
    expect(document.activeElement?.getAttribute("data-group")).toBe("6-7.99");
    expect(goesTo("1 story without a score")).toBe("/side-content?score=un");
  });

  it("says when there is no score yet", async () => {
    serve(unscoredStats);
    open("/stats?chart=scores");
    expect(await heading("No scores yet", 3)).toBeTruthy();
    expect(button("Open Side content")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Show as" })).toBeNull();
  });
});

describe("as a table", () => {
  it("holds all three side by side, and the device remembers it", async () => {
    const { user } = open("/stats?show=volumes&week=2026-07-27");
    await user.click(await screen.findByRole("button", { name: "Table" }));
    const table = await screen.findByRole("table", { name: "Pages per week" });
    expect(screen.queryByRole("group", { name: "What is counted" })).toBeNull();
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    const rows = within(table).getAllByRole("row");
    expect(rows[0]?.textContent).toBe("WeekVolumesSide storiesTotal");
    expect(rows[1]?.textContent).toBe("10 Aug – 13 Aug 2026, so far07878");
    expect(rows).toHaveLength(8);
    expect(localStorage.getItem("rezero.stats.as")).toBe("table");
    await user.click(screen.getByRole("tab", { name: /^Total pages/ }));
    const total = await screen.findByRole("table", {
      name: "Total pages at the end of each month",
    });
    expect(within(total).getAllByRole("row")[1]?.textContent).toBe("August 2026, so far254254614");
    await user.click(screen.getByRole("tab", { name: /^Scores/ }));
    const scores = await screen.findByRole("table", { name: "Scores of the side stories" });
    expect(within(scores).getAllByRole("row").at(-1)?.textContent).toBe("Without a score1");
  });

  it("shows ten of many rows, then all of them", async () => {
    serve(longStats);
    localStorage.setItem("rezero.stats.as", "table");
    const { user } = open();
    const table = await screen.findByRole("table", { name: "Pages per week" });
    expect(within(table).getAllByRole("row")).toHaveLength(11);
    await user.click(button("Show all 40 weeks"));
    expect(within(table).getAllByRole("row")).toHaveLength(41);
    expect(document.activeElement).toBe(table);
  });
});

describe("More stats", () => {
  it("opens with its address, each small panel leading to its list", async () => {
    const { user, address } = open();
    await user.click(await screen.findByRole("button", { name: "More stats" }));
    expect(await heading("Best stories still to read", 3)).toBeTruthy();
    expect(address()).toBe("/stats?more=open");
    expect(goesTo("11 stories still to read")).toBe("/side-content?status=upcoming,reading");
    expect(goesTo(/^844 side-story pages read/)).toBe("/side-content");
    expect(goesTo("10.8 days per volume, on average")).toBe("/volumes");
    expect(goesTo("5.35 average score of completed stories")).toBe("/rankings?status=completed");
    expect(goesTo("2 Bypassed")).toBe("/side-content?status=bypassed");
    expect(goesTo("All 11 in Rankings")).toBe("/rankings?status=upcoming,reading");
    expect(link(/The Night the Bells Rang/).getAttribute("href")).toBe("/side-content/bells");
  });
});

describe("the states", () => {
  it("starts on day 1 with the way to log, and no switches", async () => {
    serve(firstStats);
    open();
    expect(await heading("0 pages so far, on day 1", 1)).toBeTruthy();
    expect(button("Log reading")).toBeTruthy();
    expect(screen.getByText("Your first session draws the first bar.")).toBeTruthy();
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByRole("button", { name: "More stats" })).toBeNull();
  });

  it("says when it couldn't load", async () => {
    fakeServer({
      "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
      "GET /api/v1/views/stats": { status: 404, body: { title: "no", errorId: "E-7K2MQD" } },
    });
    open();
    expect(await screen.findByText("Couldn't load your stats")).toBeTruthy();
    expect(button("Try again")).toBeTruthy();
  });

  it("names the charts shortly on the phone, and its table too", async () => {
    onPhone();
    const { user } = open();
    expect(await screen.findByRole("tab", { name: "Weeks" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Total" })).toBeTruthy();
    await user.click(button("Table"));
    const rows = within(await screen.findByRole("table")).getAllByRole("row");
    expect(rows[0]?.textContent).toBe("WeekVolumesSideTotal");
    expect(rows[1]?.textContent).toBe("10 Aug – 13 Aug, so far07878");
  });

  it("drops what an address can't mean", () => {
    expect(
      readStats({
        chart: "pie",
        show: "all",
        week: "last",
        volume: -1,
        month: 7,
        group: "x",
        more: 1,
      }),
    ).toEqual({});
    expect(readStats({ chart: "scores", group: "9-10", volume: 4 })).toEqual({
      chart: "scores",
      group: "9-10",
      volume: 4,
    });
  });
});
