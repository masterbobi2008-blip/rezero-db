import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GuideView } from "../../api/calls";
import { dropAllViews } from "../../api/kept";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { forgetVisit } from "../names/visit";
import { cameFrom, forgetDrawn, readGuide } from "./address";
import { dayOne, guideView, nothingYet } from "./fixture";

// How it's calculated on a made-up stand-in for the server (phase 65).
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

const base = {
  "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
};
const serve = (view: GuideView) =>
  fakeServer({ ...base, "GET /api/v1/views/guide": { status: 200, body: view } });

function wide(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => {
    const max = /max-width: (\d+)px/.exec(query)?.[1];
    return {
      matches: max !== undefined && width <= Number(max),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });
}

/** Where every topic's heading stands: `at` is the one at the top of the screen. */
let at = "";
const jumps = vi.fn();
const original = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  at = "journey-day";
  jumps.mockClear();
  Element.prototype.scrollIntoView = function (this: Element) {
    at = this.id.replace("gd-h-", "");
    jumps(at);
  };
  const ids = guideView.topics.map((t) => t.id);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const id = this.id.replace("gd-h-", "");
    const top = ids.includes(id) ? (ids.indexOf(id) - ids.indexOf(at)) * 500 + 60 : 0;
    return new DOMRect(0, top, 100, 40);
  });
  serve(guideView);
});
afterEach(async () => {
  cleanup();
  forgetVisit();
  forgetDrawn();
  localStorage.clear();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (original === undefined) Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  else Object.defineProperty(Element.prototype, "scrollIntoView", original);
  await dropAllViews();
});

function open(...addresses: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const history = createMemoryHistory({
    initialEntries: addresses.length === 0 ? ["/guide"] : addresses,
  });
  const router = createRouter({ routeTree, context: { queryClient: client }, history });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, user: userEvent.setup() };
}
const topic = (name: string) => screen.findByRole("region", { name });
const list = () => screen.getByRole("navigation", { name: "Topics" });
const scrollTo = (id: string) => {
  at = id;
  act(() => {
    window.dispatchEvent(new Event("wheel"));
    window.dispatchEvent(new Event("scroll"));
  });
};

describe("How it's calculated", () => {
  it("has every topic with its maths and its sentences, and the list says where he is", async () => {
    open();
    await topic("Journey day");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("How it’s calculated");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(
      guideView.topics.map((t) => t.name),
    );
    for (const t of guideView.topics) {
      const region = await topic(t.name);
      for (const line of t.lines) within(region).getByText(line);
      expect(region.textContent).toContain(t.sentences.join(" "));
    }
    const links = within(list()).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(guideView.topics.map((t) => t.name));
    expect(links[0]?.getAttribute("aria-current")).toBe("true");
  });

  it("hides every drawing from a screen reader", async () => {
    open();
    await topic("Pace");
    const drawings = document.querySelectorAll(".gd-drawing");
    expect(drawings).toHaveLength(guideView.topics.length);
    for (const drawing of drawings) expect(drawing.getAttribute("aria-hidden")).toBe("true");
  });

  it("goes to a chosen topic, as a step, with the focus on its heading", async () => {
    const { router, user } = open();
    await topic("Journey day");
    await user.click(within(list()).getByRole("link", { name: "Pace" }));
    expect(jumps).toHaveBeenLastCalledWith("pace");
    await waitFor(() => {
      expect(router.state.location.hash).toBe("pace");
    });
    // The focus moves a frame later, once a closing sheet would have let go of it.
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Pace" }));
    });
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(jumps).toHaveBeenLastCalledWith("journey-day");
    });
  });

  it("writes the topic he scrolls to into the address, without a step", async () => {
    const { router } = open();
    await topic("Journey day");
    const steps = router.history.length;
    expect(router.state.location.hash).toBe("");
    scrollTo("arcs");
    await waitFor(() => {
      expect(router.state.location.hash).toBe("arcs");
    });
    expect(router.history.length).toBe(steps);
    expect(
      within(list())
        .getByRole("link", { name: "Arcs and the timeline" })
        .getAttribute("aria-current"),
    ).toBe("true");
    expect(jumps).not.toHaveBeenCalled();
  });

  it("opens at the topic of its address, and at the top for one it doesn't know", async () => {
    open("/guide#streaks");
    await topic("Streaks and rest days");
    expect(jumps).toHaveBeenCalledWith("streaks");
    cleanup();
    jumps.mockClear();
    open("/guide#nothing-like-it");
    await topic("Journey day");
    expect(jumps).not.toHaveBeenCalled();
  });

  it("searches in the list alone, and underlines the words where they are", async () => {
    const { user } = open();
    await topic("Journey day");
    await user.type(screen.getByRole("searchbox", { name: "Search the topics" }), "rest day");
    const results = within(list()).getAllByRole("link");
    expect(results).toHaveLength(3);
    expect(screen.getAllByRole("region")).toHaveLength(guideView.topics.length);
    await screen.findByText("3 topics found");
    // The arrows go through the results and back.
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(results[1]);
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
    await user.click(results[2] as HTMLElement);
    const streaks = await topic("Streaks and rest days");
    expect(streaks.querySelectorAll(".gd-found").length).toBeGreaterThan(0);
    expect((await topic("Pace")).querySelectorAll(".gd-found")).toHaveLength(0);
    await user.type(screen.getByRole("searchbox"), "{Escape}");
    expect(within(list()).getAllByRole("link")).toHaveLength(guideView.topics.length);
  });

  it("says so when nothing is found", async () => {
    const { user } = open();
    await topic("Journey day");
    await user.type(screen.getByRole("searchbox"), "dragon fruit");
    within(list()).getByText("Nothing about “dragon fruit” here.");
  });

  it("lays the topic of an info icon on a plate, faint around it until he moves", async () => {
    const { router, user } = open("/stats", "/guide?from=stats#pace");
    const pace = await topic("Pace");
    expect(pace.className).toContain("gd-plate");
    expect(document.querySelector(".gd-faint")).not.toBeNull();
    scrollTo("streaks");
    await waitFor(() => {
      expect(router.state.location.hash).toBe("streaks");
    });
    expect(document.querySelector(".gd-faint")).toBeNull();
    // The plate stays, and the way back is right to the page, past every step in here.
    expect(document.querySelector(".gd-plate h2")?.textContent).toBe("Pace");
    await user.click(within(list()).getByRole("link", { name: "Journey day" }));
    await user.click(within(pace).getByRole("button", { name: "Back to Stats" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/stats");
    });
    expect(router.history.location.state.__TSR_index).toBe(0);
  });

  it("knows only the app's own pages as a way back", () => {
    expect(cameFrom("volume-3")).toEqual({ name: "Volume 3", to: "/volumes/3" });
    expect(cameFrom("story-ab-12")).toEqual({ name: "the story", to: "/side-content/ab-12" });
    for (const from of ["constructor", "https://example.com", "story-../x", ""]) {
      expect(readGuide({ from })).toEqual({ from: undefined });
    }
  });

  it("on the phone leads to the topics through its button and a sheet", async () => {
    wide(412);
    const { router, user } = open();
    await topic("Journey day");
    await user.click(screen.getByRole("button", { name: "Topics: Journey day" }));
    const sheet = await screen.findByRole("dialog", { name: "Topics" });
    await user.click(within(sheet).getByRole("link", { name: "Home and Stats" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(router.state.location.hash).toBe("home-and-stats");
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Home and Stats" }));
    });
    screen.getByRole("button", { name: "Topics: Home and Stats" });
  });

  it("says what an example waits for, and keeps the sentences", async () => {
    serve(nothingYet);
    open();
    const pages = await topic("Pages read");
    within(pages).getByText("Your example appears here once you’ve logged some pages.");
    expect(pages.textContent).toContain("both ends count");
    within(await topic("Journey day")).getByText("11 Dec 2026 − 1 Jul 2026 + 1 = 164");
    cleanup();
    await dropAllViews();
    serve(dayOne);
    open();
    within(await topic("Pages read")).getByText("12 + 0 = 12");
    within(await topic("Arcs and the timeline")).getByText(/once you’ve finished an arc/);
  });

  it("shows an error with its ID and tries again", async () => {
    fakeServer({
      ...base,
      "GET /api/v1/views/guide": {
        status: 500,
        body: { type: "about:blank", title: "Error", status: 500, errorId: "E-7K2MQD" },
      },
    });
    const { user } = open();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load this page");
    expect(alert.textContent).toContain("E-7K2MQD");
    serve(guideView);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await topic("Pace");
  });
});
