import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropAllViews } from "../../api/kept";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { matches, noFilters, readSearch, searchFrom, sorted, sortFrom } from "./filter";
import { lantern, viewOf } from "../story/fixture";
import { emptyView, sampleView } from "./fixture";

// The Side content list on a made-up stand-in for the server (phase 32), as Bobi's picks describe it: the
// header, the chips whose counts follow the filters, the arcs, "Reading now", sorting with
// "Keep arcs together", the views, the states, the phone's sheets and the address.
configure({ asyncUtilTimeout: 15_000 });
// Whole pages in jsdom are slow when every test file runs at once.
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  Element.prototype.scrollIntoView = () => undefined;
  serve({ status: 200, body: sampleView });
});
afterEach(async () => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

/** A signed-in server whose list answers as given. */
function serve(list: Parameters<typeof fakeServer>[0][string]) {
  return fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/side-content": list,
  });
}

/** A browser whose media queries say what the test says (the rest are false). */
function media(matching: string[]) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}
const phone = () => {
  media(["(max-width: 700px)"]);
};

function open(address = "/side-content") {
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

// The heading is there while loading; the list's own words say the answer has come.
const ready = () => screen.findByRole("heading", { level: 1, name: "Side content" });
const listed = async () => {
  await ready();
  await waitFor(() => {
    expect(document.querySelector(".sl-subtitle")).toBeTruthy();
  });
};
const chip = (name: RegExp) =>
  within(screen.getByRole("group", { name: "Status" })).getByRole("button", { name });
const rowsOf = () => document.querySelectorAll("[data-story]");
const showing = (text: string) =>
  screen.getByText((_, el) => el?.tagName === "P" && el.textContent.startsWith(text));

describe("filtering and sorting", () => {
  it("matches by search text: names, characters, aliases, places and Focus words", () => {
    const found = (q: string) =>
      sampleView.stories.filter((s) => matches(s, { ...noFilters, q })).map((s) => s.title);
    expect(found("ferry")).toEqual(["A Ferry Too Early"]);
    expect(found("lamplighter")).toContain("An Alternate Ending"); // an alias of Alder
    expect(found("north road")).toContain("A Map Without Names");
    expect(found("rooftop")).toEqual(["Cassia Counts the Stars"]);
    expect(found("zzz")).toEqual([]);
    // Word order and apostrophes don't matter (03, "Search").
    expect(found("early ferry")).toEqual(["A Ferry Too Early"]);
    expect(found("Fenwicks off day")).toEqual(["Fenwick's Day Off"]);
    expect(found("fenwick’s day")).toEqual(["Fenwick's Day Off"]);
  });

  it("orders by score with the unscored last, whatever the direction", () => {
    for (const dir of ["asc", "desc"] as const) {
      const order = sorted(sampleView.stories, "score", dir);
      expect(order.at(-1)?.title).toBe("An Alternate Ending");
    }
    expect(sorted(sampleView.stories, "score", "desc")[0]?.title).toBe(
      "The Lantern Keeper's Long Night",
    );
  });

  it("keeps the address small and reads it back", () => {
    const search = searchFrom({ ...noFilters, placements: ["2"], bands: ["un"], arc: 2 });
    expect(search.placement).toBe(2);
    expect(search.status).toBeUndefined();
    expect(readSearch({ placement: 2, arc: 2, status: "completed", junk: 1 })).toEqual({
      placement: 2,
      arc: 2,
      status: "completed",
    });
    expect(sortFrom("score-desc")).toEqual({ key: "score", dir: "desc" });
    expect(sortFrom("nonsense")).toEqual({ key: "arc", dir: "asc" });
  });
});

describe("the page", () => {
  it("shows the header, the counts, Reading now and the arc banners", async () => {
    open();
    await listed();
    expect(document.querySelector(".sl-subtitle")?.textContent).toBe("24 stories · 2 reading now");
    expect(chip(/Completed/).textContent).toContain("14");
    expect(chip(/Dropped/).textContent).toContain("0");
    expect(showing("Showing 24 of 24 stories · scores use rubric v3")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Reading now" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Arc 1" })).toBeTruthy();
    expect(screen.getByRole("table", { name: "Side stories" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
  });

  it("makes the counts follow the filters, and Clear all puts them back", async () => {
    const user = userEvent.setup();
    const router = open("/side-content?status=completed&camp=lantern");
    await listed();
    expect(showing("Showing 9 of 24 stories")).toBeTruthy();
    expect(chip(/Upcoming/).textContent).toContain("2");
    expect(chip(/Reading/).textContent).toContain("0");
    expect(screen.getByText("4 of 6 stories")).toBeTruthy();
    expect(screen.getByText("1 of 8 stories")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Reading now" })).toBeNull();
    expect(screen.getByRole("button", { name: /More filters/ }).textContent).toContain("1");
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => {
      expect(showing("Showing 24 of 24 stories")).toBeTruthy();
    });
    expect(router.state.location.search).toEqual({});
  });

  it("puts a chip's choice in the address, and Back undoes it", async () => {
    const user = userEvent.setup();
    const router = open();
    await listed();
    await user.click(chip(/Completed/));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ status: "completed" });
    });
    expect(chip(/Completed/).getAttribute("aria-pressed")).toBe("true");
    router.history.back();
    await waitFor(() => {
      expect(chip(/Completed/).getAttribute("aria-pressed")).toBe("false");
    });
  });

  it("searches as you type, and says when nothing matches", async () => {
    const user = userEvent.setup();
    const router = open();
    await listed();
    await user.type(screen.getByRole("searchbox", { name: "Search stories" }), "zzz");
    expect(await screen.findByRole("heading", { name: "No stories match" })).toBeTruthy();
    expect(screen.getByText('Nothing matches "zzz" with these filters.')).toBeTruthy();
    expect(router.state.location.search).toEqual({ q: "zzz" });
    await waitFor(() => {
      expect(
        screen.getAllByRole("status").some((el) => el.textContent === "Showing 0 of 24 stories"),
      ).toBe(true);
    });
  });

  it("sorts from a header, with aria-sort, and can run the sort across the arcs", async () => {
    const user = userEvent.setup();
    const router = open();
    await listed();
    await user.click(screen.getByRole("button", { name: "Sort by Score" }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ sort: "score-desc" });
    });
    const header = screen.getByRole("columnheader", { name: /Score/ });
    expect(header.getAttribute("aria-sort")).toBe("descending");
    expect(screen.getByRole("heading", { name: "Arc 1" })).toBeTruthy();
    await user.click(screen.getByRole("switch", { name: "Keep arcs together" }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Arc 1" })).toBeNull();
    });
    expect(router.state.location.search).toEqual({ sort: "score-desc", together: 0 });
    expect(localStorage.getItem("rezero.side.together")).toBe("0");
    // A row outside the arc sections starts its source line with its arc.
    expect(screen.getAllByText("Arc 3 · Special volume · Lanternbook 1").length).toBeGreaterThan(0);
  });

  it("switches the view, remembers it and mirrors it into the address", async () => {
    const user = userEvent.setup();
    const router = open();
    await listed();
    await user.click(screen.getByRole("button", { name: "Covers" }));
    await waitFor(() => {
      expect(screen.queryByRole("table")).toBeNull();
    });
    expect(screen.getAllByText("Cover coming").length).toBeGreaterThan(20);
    expect(screen.getAllByText("Not reached yet").length).toBe(2);
    expect(router.state.location.search).toEqual({ view: "covers" });
    expect(localStorage.getItem("rezero.side.view")).toBe("covers");
    cleanup();
    const again = open();
    await listed();
    await waitFor(() => {
      expect(again.state.location.search).toEqual({ view: "covers" });
    });
  });

  it("opens More filters as a panel and filters as you pick", async () => {
    const user = userEvent.setup();
    open();
    await listed();
    await user.click(screen.getByRole("button", { name: /More filters/ }));
    await user.click(screen.getByRole("button", { name: "Camp Harbour" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /More filters/ }).textContent).toContain("1");
    });
    await user.click(screen.getByRole("switch", { name: "Only stories to confirm" }));
    await waitFor(() => {
      expect(showing("Showing 2 of 24 stories")).toBeTruthy();
    });
    await user.click(screen.getByRole("button", { name: "Hide filters" }));
    expect(screen.queryByRole("button", { name: "Hide filters" })).toBeNull();
  });

  it("shows the loading state until the answer comes", async () => {
    serve("never");
    open();
    await ready();
    expect(await screen.findByText("Loading…")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows the first day when there are no stories", async () => {
    serve({ status: 200, body: emptyView });
    open();
    await ready();
    expect(await screen.findByText("No side stories yet")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows the error state with the server's error ID", async () => {
    serve({ status: 500, body: { title: "Something went wrong.", errorId: "E-4F9RTA" } });
    open();
    await ready();
    expect(await screen.findByText("Couldn't load your side stories")).toBeTruthy();
    expect(screen.getByText("Error ID: E-4F9RTA")).toBeTruthy();
  });

  it("offline: the kept copy says when it is from, filters, and Add entry is unavailable", async () => {
    const user = userEvent.setup();
    open();
    await listed();
    await screen.findByRole("table", { name: "Side stories" });
    cleanup();
    serve("offline");
    open();
    await listed();
    expect(await screen.findByText(/^As of /)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add entry" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    await user.click(chip(/Completed/));
    await waitFor(() => {
      expect(showing("Showing 14 of 24 stories")).toBeTruthy();
    });
  });

  it("finds a character by typing, and counts supporting ones too", async () => {
    const user = userEvent.setup();
    const router = open();
    await listed();
    await user.click(screen.getByRole("button", { name: /More filters/ }));
    await user.type(screen.getByRole("searchbox", { name: "Character" }), "dun");
    await user.click(await screen.findByRole("option", { name: "Dunmore" }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ character: "dunmore" });
    });
    // Three stories with Dunmore as a main character, and one where Dunmore only supports.
    expect(showing("Showing 4 of 24 stories")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Character" }).getAttribute("value")).toBe("");
    await user.click(screen.getByRole("button", { name: "Dunmore" }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
  });

  it("goes to a story and back, to the same filters", async () => {
    const user = userEvent.setup();
    const router = open("/side-content?status=completed");
    await listed();
    // Whichever story is opened, the pretend server answers with a made-up one.
    const link = screen.getByRole("link", { name: "A Ferry Too Early" });
    const id = link.getAttribute("href")?.split("?")[0]?.split("/").pop() ?? "";
    fakeServer({
      "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
      "GET /api/v1/views/side-content": { status: 200, body: sampleView },
      [`GET /api/v1/views/stories/${id}`]: { status: 200, body: viewOf(lantern) },
    });
    await user.click(link);
    await screen.findByRole("heading", { level: 1, name: "The Lantern Keeper’s Long Night" });
    // The way back, at the top of the story.
    await user.click(screen.getByRole("button", { name: "Side content" }));
    await listed();
    expect(router.state.location.search).toEqual({ status: "completed" });
  });
});

describe("on the phone", () => {
  it("shows cards, and a tap opens the peek with Open story and Log reading", async () => {
    phone();
    const user = userEvent.setup();
    const router = open();
    await listed();
    expect(screen.queryByRole("table")).toBeNull();
    expect(rowsOf().length).toBe(26); // 24 stories, and the two being read again
    const card = document.querySelector<HTMLElement>('[data-story="sample-22"] button');
    if (card === null) throw new Error("no card");
    await user.click(card);
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByRole("button", { name: "Open story" })).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: "Log reading" })).toBeTruthy();
    expect(sheet.textContent).toContain("10 of 197 pages");
    await user.click(within(sheet).getByRole("button", { name: "Log reading" }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ story: "sample-22" });
    });
  });

  it("has a search button, a More filters sheet and a Sort sheet", async () => {
    phone();
    const user = userEvent.setup();
    const router = open();
    await listed();
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(screen.getByRole("searchbox", { name: "Search stories" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close the search" }));
    await user.click(screen.getByRole("button", { name: /More filters/ }));
    let sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "Camp Harbour" }));
    await within(sheet).findByRole("button", { name: /^Show \d+ stories$/ });
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: "Sort" }));
    sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("radio", { name: "Name" }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ camp: "harbour", sort: "name-asc" });
    });
    expect(within(sheet).getByRole("button", { name: "A to Z" })).toBeTruthy();
  });
});
