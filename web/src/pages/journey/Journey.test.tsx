import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JourneyView } from "../../api/client";
import { dropAllViews } from "../../api/kept";
import { routeTree } from "../../routeTree.gen";
import { fakeServer } from "../../test-server";
import { breakJourney, firstDay, longJourney, readingJourney, sampleJourney } from "./fixture";
import { forgetVisit } from "./visit";

// Journey on a made-up stand-in for the server (phase 49), as Bobi's picks describe it: the top,
// a line per arc, what is open under it with its address, the table, and the states.
configure({ asyncUtilTimeout: 15_000 });
vi.setConfig({ testTimeout: 30_000 });

type Replies = Parameters<typeof fakeServer>[0];

const serve = (view: JourneyView, more: Replies = {}) =>
  fakeServer({
    "GET /api/v1/session": { status: 200, body: { name: "Reader", devices: [] } },
    "GET /api/v1/views/journey": { status: 200, body: view },
    ...more,
  });

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => undefined);
  serve(sampleJourney);
});
afterEach(async () => {
  cleanup();
  forgetVisit();
  document.documentElement.removeAttribute("data-scene");
  vi.unstubAllGlobals();
  await dropAllViews();
});

function open(address = "/journey") {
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
  return { router, user: userEvent.setup() };
}

const heading = (name: string, level = 2) => screen.findByRole("heading", { level, name });

describe("the top and the picture", () => {
  it("says the day of the journey, and draws a line per arc, his own marked", async () => {
    open();
    expect(await heading("Day 21 of your journey", 1)).toBeTruthy();
    expect(document.title).toBe("Journey · Re:Zero DB");
    expect(screen.getByText("21 Jul 2026, started on 1 Jul 2026")).toBeTruthy();
    const arcs = within(screen.getByRole("list", { name: "Your arcs" }));
    const names = arcs.getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["Arc 1, 6 days", "Arc 2, 15 days so far"]);
    expect(arcs.getByRole("button", { current: true }).textContent).toBe("Arc 2");
    expect(document.querySelectorAll(".jn-spine")).toHaveLength(3);
    expect(document.querySelectorAll(".jn-booklet")).toHaveLength(3);
  });

  it("draws a volume's days tall, side stories' half as tall, both together, and the rest flat", async () => {
    open();
    await heading("Day 21 of your journey", 1);
    const line = document.querySelectorAll(".jn-line")[1];
    const days = (name: string) => line?.querySelectorAll(name).length;
    expect([days(".jn-tall"), days(".jn-half"), days(".jn-flat")]).toEqual([7, 4, 5]);
    expect(days(".jn-light")).toBe(3);
  });

  it("ends with the next book, and with today's ring only while nothing is logged", async () => {
    open();
    await heading("Day 21 of your journey", 1);
    expect(screen.getByText(/Volume 4/).textContent).toBe("Volume 4is next");
    expect(document.querySelector(".jn-ring")).toBeNull();
    cleanup();
    serve(breakJourney);
    open();
    await heading("Day 30 of your journey", 1);
    expect(document.querySelector(".jn-ring")).not.toBeNull();
    expect(document.querySelector(".jn-break")?.textContent).toBe("9 days so far9");
  });

  it("shows how long an arc has run while its volume is being read, instead of a next book", async () => {
    serve(readingJourney);
    open();
    await heading("Day 21 of your journey", 1);
    expect(document.querySelector(".jn-next")).toBeNull();
    expect(screen.getByText("2 days so far")).toBeTruthy();
    expect(document.querySelectorAll(".ss-reading")).toHaveLength(1);
  });

  it("draws every line lower from five arcs on", async () => {
    serve(longJourney);
    open();
    await heading("Day 600 of your journey", 1);
    expect(document.querySelector(".jn-low")).not.toBeNull();
  });
});

describe("what is open", () => {
  it("is his own arc on arrival, with how its days were spent", async () => {
    open();
    const part = (await heading("Arc 2")).closest("section");
    expect(part?.textContent).toContain("7 Jul – 21 Jul 2026, so far");
    expect(part?.textContent).toContain("15 days, 200 pages");
    const words = within(part as HTMLElement).getAllByRole("listitem");
    expect(words.map((w) => w.textContent)).toEqual([
      "6 with a volume",
      "3 with side stories",
      "1 with both",
      "5 not read",
    ]);
  });

  it("goes into the address, so Back returns; the same press and Escape bring his arc back", async () => {
    const { router, user } = open();
    await heading("Arc 2");
    const first = screen.getByRole("button", { name: "Arc 1, 6 days" });
    await user.click(first);
    expect(await heading("Arc 1")).toBeTruthy();
    expect(router.state.location.search).toEqual({ open: "arc-1" });
    expect(screen.getByRole("status").textContent).toBe("Arc 1");
    router.history.back();
    expect(await heading("Arc 2")).toBeTruthy();
    await user.click(first);
    await heading("Arc 1");
    await user.click(first);
    await heading("Arc 2");
    await user.click(first);
    await heading("Arc 1");
    await user.keyboard("{Escape}");
    expect(await heading("Arc 2")).toBeTruthy();
    expect(router.state.location.search).toEqual({});
  });

  it("opens from an address, and an unknown one shows his arc", async () => {
    open("/journey?open=arc-1");
    expect(await heading("Arc 1")).toBeTruthy();
    cleanup();
    open("/journey?open=arc-44");
    expect(await heading("Arc 2")).toBeTruthy();
    cleanup();
    open("/journey?open=<b>");
    expect(await heading("Arc 2")).toBeTruthy();
  });
});

describe("Everything in numbers", () => {
  it("is folded, and holds the picture as a table whose arcs open", async () => {
    const { user } = open();
    const fold = await screen.findByRole("button", { name: "Everything in numbers" });
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("table")).toBeNull();
    await user.click(fold);
    const table = within(screen.getByRole("table", { name: /^Every volume and every stretch/ }));
    expect(table.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "What",
      "Dates",
      "Days",
      "Read",
      "Not read",
      "Pages",
      "Pages a day",
    ]);
    const rows = table.getAllByRole("rowheader").map((h) => h.firstChild?.textContent);
    expect(rows).toEqual([
      "Volume 1",
      "Side stories",
      "Arc 1",
      "Volume 2",
      "Side stories",
      "Volume 3",
      "Side stories",
      "Arc 2",
    ]);
    await user.click(table.getByRole("button", { name: "Arc 1" }));
    expect(await heading("Arc 1")).toBeTruthy();
  });
});

describe("the other states", () => {
  it("day 1: the ring, Volume 1 and a way to log, with no key and no table", async () => {
    serve(firstDay);
    const { router, user } = open();
    expect(await heading("Nothing read yet")).toBeTruthy();
    expect(screen.getAllByText("It starts today, 1 Jul 2026").length).toBeGreaterThan(0);
    expect(document.querySelector(".jn-ring")).not.toBeNull();
    expect(screen.queryByRole("list", { name: "What the marks mean" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Everything in numbers" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Log reading" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/log");
    });
  });

  it("says when the journey couldn't be loaded, and tries again", async () => {
    serve(sampleJourney, {
      "GET /api/v1/views/journey": {
        status: 500,
        body: { type: "about:blank", title: "Broken", status: 500, errorId: "E-MADEUP" },
      },
    });
    const { user } = open();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load your journey");
    expect(alert.textContent).toContain("Error ID: E-MADEUP");
    serve(sampleJourney);
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await heading("Day 21 of your journey", 1)).toBeTruthy();
  });

  it("offline, shows the copy kept on this device, with when it was made", async () => {
    open();
    await heading("Day 21 of your journey", 1);
    cleanup();
    vi.stubGlobal("fetch", (url: Request) =>
      url.url.includes("/session")
        ? Promise.resolve(Response.json({ name: "Reader", devices: [] }))
        : Promise.reject(new TypeError("Failed to fetch")),
    );
    open();
    expect(await heading("Day 21 of your journey", 1)).toBeTruthy();
    expect(screen.getByText(/This is the copy saved on this device/)).toBeTruthy();
    expect(screen.getByText(/^As of /)).toBeTruthy();
  });
});
