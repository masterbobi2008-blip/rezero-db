import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../../api/kept";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { sampleView } from "../side-content/fixture";
import { lantern, viewOf } from "../story/fixture";
import { noScores, sampleRankings } from "./fixture";
import { groupsOf, noRankFilters, placed, rankWords, stepLevel, subtitleOf } from "./rank";

// Rankings on a made-up stand-in for the server (phase 41), as Bobi's picks describe it: the
// podium, the score groups, joined ranks, both ranks inside a filter, the footnotes, the states,
// the phone's cards and sheet, and the way there and back.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
  serve({ status: 200, body: sampleRankings });
});
afterEach(async () => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function serve(rankings: Parameters<typeof fakeServer>[0][string]) {
  return fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/rankings": rankings,
    "GET /api/v1/views/side-content": { status: 200, body: sampleView },
    [`GET /api/v1/views/stories/${lantern.id}`]: { status: 200, body: viewOf(lantern) },
  });
}

const phone = () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-width: 700px)",
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

function open(address = "/rankings") {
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
  return router;
}

const listed = () => screen.findByRole("list", { name: "The podium" });
const subtitle = () => document.querySelector(".rk-subtitle")?.textContent;
const podiumNames = () =>
  within(screen.getByRole("list", { name: "The podium" }))
    .getAllByRole("link")
    .map((a) => a.textContent);
const headings = () =>
  screen.getAllByRole("heading", { level: 2 }).map((h) => h.parentElement?.textContent);

describe("counting places", () => {
  const all = placed(sampleRankings, noRankFilters);

  it("keeps the server's ranks when nothing is filtered, and skips after a shared one", () => {
    expect(all.map((p) => p.place)).toEqual(sampleRankings.stories.map((s) => s.rank));
    expect(all.filter((p) => p.shared).map((p) => p.place)).toEqual([6, 6]);
  });

  it("ranks inside a filter, and joins only stories that are both showing", () => {
    const arc2 = placed(sampleRankings, { ...noRankFilters, arc: 2 });
    expect(arc2.map((p) => p.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(arc2.slice(0, 3).map((p) => p.story.rank)).toEqual([5, 6, 12]);
    expect(arc2.some((p) => p.shared)).toBe(false);
  });

  it("puts the podium's stories in the first heading's count, and drops an empty group", () => {
    const groups = groupsOf(sampleRankings, all);
    expect(groups.map((g) => `${g.heading}: ${g.count}`)).toEqual([
      "9 to 10: 4 stories, 3 on the podium",
      "8 to 8.99: 3 stories",
      "6 to 7.99: 6 stories",
      "5 to 5.99: 4 stories",
      "4 to 4.99: 2 stories",
      "2 to 3.99: 3 stories",
      "0 to 1.99: 4 stories",
    ]);
    expect(groups[1]?.entries.map((e) => e.rows.length)).toEqual([1, 2]);
    const three = groupsOf(sampleRankings, all.slice(0, 3));
    expect(three).toEqual([]);
  });

  it("stands tied steps level", () => {
    const tie = (ranks: number[]) => {
      const rows = placed(
        {
          ...sampleRankings,
          stories: sampleRankings.stories
            .slice(0, 3)
            .map((s, i) => ({ ...s, rank: ranks[i] ?? 1 })),
        },
        noRankFilters,
      );
      return rows.map((_, i) => stepLevel(rows, i));
    };
    expect(tie([1, 2, 3])).toEqual([1, 2, 3]);
    expect(tie([1, 1, 3])).toEqual([1, 1, 3]);
    expect(tie([1, 2, 2])).toEqual([1, 2, 2]);
  });

  it("says the filters and the rank in words", () => {
    const filters = { arc: 1, statuses: ["dropped" as const], camps: ["lantern"] };
    expect(subtitleOf(sampleRankings, filters, 0)).toBe("0 of 26 stories · Arc 1 · 2 filters");
    const [first] = all;
    const sixth = all[5];
    if (first === undefined || sixth === undefined) throw new Error("no rows");
    expect(rankWords(first, undefined)).toBe("Rank 1");
    expect(rankWords(sixth, undefined)).toBe("Rank 6, shared");
    expect(rankWords({ ...sixth, place: 4, shared: false }, 11)).toBe("Rank 4 of 11, 6 overall");
  });
});

describe("the page", () => {
  it("shows the podium in the order 1, 2, 3, the groups and both footnotes", async () => {
    open();
    await listed();
    expect(subtitle()).toBe("26 stories scored with v3");
    expect(podiumNames()).toEqual([
      "The Night the Bells Rang",
      "The Lantern Keeper's Long Night",
      "Harbour in Winter",
    ]);
    expect(headings()[0]).toBe("9 to 104 stories, 3 on the podium");
    expect(screen.getAllByText("Rank 6, shared")).toHaveLength(2);
    expect(document.querySelectorAll(".rk-one")).toHaveLength(1);
    expect(document.querySelectorAll(".rk-row")).toHaveLength(23);
    expect(document.querySelectorAll(".rk-row-top")).toHaveLength(7);
    expect(
      screen.getByText(
        "3 stories show 10.00 because the scale stops at 10. Their uncapped value decides the order.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "An Alternate Ending" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
    expect(document.querySelector(".rk-overall")).toBeNull();
  });

  it("re-ranks inside an arc, with the overall rank beside it", async () => {
    const user = userEvent.setup();
    const router = open();
    await listed();
    await user.click(screen.getByRole("button", { name: /^Arc 2/ }));
    await waitFor(() => {
      expect(subtitle()).toBe("11 of 26 stories · Arc 2");
    });
    expect(router.state.location.search).toEqual({ arc: 2 });
    expect(podiumNames()).toEqual([
      "A Map Without Names",
      "The Weaver's Promise",
      "The Quiet Festival",
    ]);
    expect(screen.getByText("Rank 3 of 11, 12 overall")).toBeTruthy();
    // The arc leaves the detail lines; a story with nothing else has none.
    expect(document.querySelector(".rk-podium")?.textContent).not.toContain("Arc 2");
    expect(document.querySelector(".rk-podium")?.textContent).toContain("after Volume 4");
    expect(document.querySelector(".rk-foot")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => {
      expect(subtitle()).toBe("26 stories scored with v3");
    });
  });

  it("filters by status and camp, counts follow, and Escape closes the panel", async () => {
    const user = userEvent.setup();
    open("/rankings?camp=lantern");
    await listed();
    expect(subtitle()).toBe("13 of 26 stories · 1 filter");
    const more = screen.getByRole("button", { name: /More filters/ });
    await user.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    const status = screen.getByRole("group", { name: "Status" });
    expect(within(status).getByRole("button", { name: /Completed/ }).textContent).toContain("9");
    expect(screen.getByRole("group", { name: "Camp" }).textContent).toContain("No camp4");
    await user.click(within(status).getByRole("button", { name: /Bypassed/ }));
    await waitFor(() => {
      expect(subtitle()).toBe("1 of 26 stories · 2 filters");
    });
    expect(podiumNames()).toEqual(["The Boathouse Party: Evening Edition"]);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Status" })).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it("says when nothing matches, and points to the unscored ones on the list", async () => {
    serve({
      status: 200,
      body: {
        ...sampleRankings,
        unscored: [
          ...sampleRankings.unscored,
          { id: "b", title: "Another Ending", arc: 1, status: "upcoming" },
        ],
      },
    });
    open("/rankings?status=dropped");
    expect(await screen.findByRole("heading", { level: 2, name: "No stories match" })).toBeTruthy();
    expect(subtitle()).toBe("0 of 26 stories · 1 filter");
    cleanup();
    open("/rankings?arc=1");
    await listed();
    const link = screen.getByRole("link", { name: "See them on Side content." });
    expect(link.getAttribute("href")).toBe("/side-content?arc=1&score=un");
  });

  it("offers Side content when no story has a score", async () => {
    serve({ status: 200, body: noScores });
    open();
    expect(await screen.findByRole("heading", { name: "No scored stories yet" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go to Side content" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Arc" })).toBeNull();
    expect(subtitle()).toBeUndefined();
  });

  it("says so when the rankings can't be loaded, and has its heading while loading", async () => {
    serve({ status: 500, body: { title: "x", status: 500, errorId: "E-4F9RTA" } });
    open();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load your rankings");
    expect(screen.getByRole("alert").textContent).toContain("Error ID: E-4F9RTA");
    cleanup();
    serve("never");
    open();
    expect(await screen.findByRole("heading", { level: 1, name: "Rankings" })).toBeTruthy();
    expect(screen.getByText("Loading…")).toBeTruthy();
  });

  it("keeps a copy for when the server can't be reached", async () => {
    open();
    await listed();
    cleanup();
    serve("offline");
    open("/rankings?arc=3");
    await listed();
    expect(subtitle()).toBe("10 of 26 stories · Arc 3");
    expect(screen.getByText(/^As of /)).toBeTruthy();
    expect(screen.getByText(/This is the copy saved on this device/)).toBeTruthy();
  });
});

describe("the phone", () => {
  it("shows cards and rows that are links, and filters in a sheet", async () => {
    phone();
    const user = userEvent.setup();
    open("/rankings?arc=2");
    await listed();
    const card = within(screen.getByRole("list", { name: "The podium" })).getAllByRole("link")[0];
    expect(card?.textContent).toContain("Rank 1 of 11, 5 overall");
    const row = document.querySelector("a.rk-row");
    expect(row?.textContent).toContain("Completed");
    await user.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = await screen.findByRole("dialog", { name: "Filters" });
    await user.click(within(sheet).getByRole("button", { name: /Completed/ }));
    expect(await within(sheet).findByRole("button", { name: "Show 5 stories" })).toBeTruthy();
    await user.click(within(sheet).getByRole("button", { name: "Show 5 stories" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("gives an uncapped score its word for screen readers only", async () => {
    phone();
    serve({
      status: 200,
      body: {
        ...sampleRankings,
        stories: sampleRankings.stories.map((s) =>
          s.rank === 4 ? { ...s, score: { ...s.score, showUncapped: true } } : s,
        ),
      },
    });
    open();
    await listed();
    const word = document.querySelector(".rk-row .rk-uncapped span");
    expect(word?.className).toBe("sr-only");
  });
});

describe("the way there and back", () => {
  it("is a tab of Side content, there when the list failed too", async () => {
    const user = userEvent.setup();
    const router = open("/side-content");
    const tabs = await screen.findByRole("navigation", { name: "Side content" });
    await user.click(within(tabs).getByRole("link", { name: "Rankings" }));
    await listed();
    expect(router.state.location.pathname).toBe("/rankings");
    // Rankings belongs to Side content.
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("button", { name: /^Side content/ }).textContent).toContain(
      "current section",
    );
    cleanup();
    fakeServer({
      "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
      "GET /api/v1/views/side-content": { status: 500, body: { title: "x", status: 500 } },
    });
    await dropAllViews();
    open("/side-content");
    await screen.findByRole("alert");
    const there = screen.getByRole("navigation", { name: "Side content" });
    expect(within(there).getByRole("link", { name: "Rankings" })).toBeTruthy();
  });

  it("comes back from a story to its place, with the focus on its link", async () => {
    const user = userEvent.setup();
    const [first] = sampleRankings.stories;
    if (first === undefined) throw new Error("no story");
    serve({
      status: 200,
      body: {
        ...sampleRankings,
        stories: [{ ...first, id: lantern.id }, ...sampleRankings.stories.slice(1)],
      },
    });
    const router = open();
    await listed();
    await user.click(screen.getByRole("link", { name: first.title }));
    await user.click(await screen.findByRole("button", { name: "Rankings" }));
    await listed();
    expect(router.state.location.pathname).toBe("/rankings");
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe(first.title);
    });
    expect(document.querySelector(".rk-block.sl-glow")).toBeTruthy();
  });

  it("opens at the score group the address names, until something is filtered", async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.getAttribute("aria-label") ?? "");
    };
    const router = open("/rankings?group=5-5.99");
    await listed();
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("5 to 5.99");
    });
    expect(seen).toEqual(["5 to 5.99"]);
    await user.click(
      within(screen.getByRole("group", { name: "Arc" })).getByRole("button", { name: /^Arc 1/ }),
    );
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ arc: 1 });
    });
  });
});
